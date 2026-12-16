require('reflect-metadata')
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { Module, UnauthorizedException } = require('@nestjs/common')
const { gzipSync } = require('node:zlib')
const { GUARDS_METADATA } = require('@nestjs/common/constants')
const { WorkspaceGuard } = require('./dist/common/context/workspace.guard')
const { SyntheticPreviewEnabledGuard, configureSyntheticPreviewBody, isDefaultFormRequest, isDefaultJsonRequest } =
  require('./dist/gateway/synthetic-preview-http')
const { NestFactory } = require('@nestjs/core')
const { NexusGatewayController } = require('./dist/gateway/nexus-gateway.controller')
const { AuthService } = require('./dist/auth/auth.service')
const { DatabaseService } = require('./dist/database/database.service')

test('Synthetic specialist previews are gated, client-isolated, deterministic, and safe to repeat', async (t) => {
  const prevEnv = process.env.NODE_ENV
  const prevEnable = process.env.NEXUS_SYNTHETIC_PREVIEW_ENABLED
  t.after(() => {
    if (prevEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevEnv
    if (prevEnable === undefined) delete process.env.NEXUS_SYNTHETIC_PREVIEW_ENABLED
    else process.env.NEXUS_SYNTHETIC_PREVIEW_ENABLED = prevEnable
  })
  assert.deepEqual(Reflect.getMetadata(GUARDS_METADATA, NexusGatewayController.prototype.preview),
    [SyntheticPreviewEnabledGuard, WorkspaceGuard])
  process.env.NODE_ENV = 'test'
  delete process.env.NEXUS_SYNTHETIC_PREVIEW_ENABLED
  let authCalls = 0
  let membershipCalls = 0
  class PreviewTestModule {}
  Module({
    controllers: [NexusGatewayController],
    providers: [
      { provide: AuthService, useValue: { authenticate: async (header) => {
        authCalls += 1
        if (header === 'Bearer fixture-token-a') return { sub: 'fixture-user-a' }
        if (header === 'Bearer fixture-token-b') return { sub: 'fixture-user-b' }
        throw new UnauthorizedException()
      } } },
      { provide: DatabaseService, useValue: { workspaceMembership: {
        findUnique: async ({ where: { workspaceId_userId: { workspaceId } } }) => {
          membershipCalls += 1
          if (workspaceId !== 'fixture-workspace' && workspaceId !== 'other-member-workspace') return null
          return { role: 'viewer', isActive: true, workspace: { isActive: true }, user: { isActive: true } }
        },
      } } },
    ],
  })(PreviewTestModule)
  const app = await NestFactory.create(PreviewTestModule, { logger: false, abortOnError: false, bodyParser: false })
  t.after(() => app.close())
  configureSyntheticPreviewBody(app)
  app.useBodyParser('json', { type: isDefaultJsonRequest })
  app.useBodyParser('urlencoded', { extended: true, type: isDefaultFormRequest })
  app.setGlobalPrefix('api/v1')
  await app.listen(0, '127.0.0.1')
  const url = (await app.getUrl()) + '/api/v1/gateway/preview'
  const body = {
    version: 1, mode: 'synthetic', specialist: 'accountant', capability: 'invoice-reconciliation',
    client: 'fixture-client-a', scenario: 'partial',
  }
  const request = (input = body, user = 'a', workspace = 'fixture-workspace', rawJson, endpoint = url, headers = {}) => fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(user ? { Authorization: `Bearer fixture-token-${user}` } : {}),
      'X-Workspace-Id': workspace,
      ...headers,
    },
    body: rawJson !== undefined ? rawJson : JSON.stringify(input),
  })

  assert.equal((await request()).status, 404)
  process.env.NEXUS_SYNTHETIC_PREVIEW_ENABLED = 'true'
  process.env.NODE_ENV = 'production'
  assert.equal((await request()).status, 404)
  assert.equal((await request({ ...body, extra: 'x'.repeat(2048) })).status, 404)
  process.env.NODE_ENV = 'development'
  assert.equal((await request()).status, 404)
  assert.equal((await request(body, null, 'fixture-workspace', 'do-not-echo', url.replace('/gateway/preview', '/GATEWAY/PREVIEW/') + '?q=test')).status, 404)
  assert.equal(authCalls, 0)
  assert.equal(membershipCalls, 0)
  process.env.NODE_ENV = 'test'

  assert.equal((await fetch(url)).status, 404)
  assert.equal((await fetch(url, { method: 'HEAD' })).status, 404)
  assert.equal((await request(body, null)).status, 401)
  assert.equal((await request(body, 'a', 'not-a-member')).status, 403)
  assert.equal((await request(body, 'a', 'other-member-workspace')).status, 403)
  assert.equal((await request(body, 'b')).status, 403)
  assert.equal((await request({ ...body, client: 'fixture-client-b' }, 'a')).status, 403)
  assert.equal((await request({ ...body, client: 'fixture-client-b', scenario: 'invalid' }, 'a')).status, 403)

  const secondClient = await request({ ...body, client: 'fixture-client-b', scenario: 'matched' }, 'b')
  assert.equal(secondClient.status, 200)
  assert.deepEqual((await secondClient.json()).data, {
    version: 1, mode: 'synthetic', specialist: 'accountant', capability: 'invoice-reconciliation',
    status: 'matched', amounts: { currency: 'MVR', invoiceMinor: 10000, paymentMinor: 10000, differenceMinor: 0 },
    findings: ['AMOUNTS_MATCH'], unresolvedIssues: [],
  })
  for (const invalid of [{ ...body, invoice: 'do-not-echo' }, { ...body, client: 'do-not-echo' },
    { ...body, specialist: 'developer' }, { ...body, version: 2 }, { ...body, mode: 'production' }]) {
    const denied = await request(invalid)
    assert.equal(denied.status, 400)
    assert.doesNotMatch(await denied.text(), /do-not-echo/)
  }
  const alias = url.replace('/gateway/preview', '/GATEWAY/PREVIEW/') + '?q=test'
  const malformed = await request(body, 'a', 'fixture-workspace', 'do-not-echo-malformed', alias)
  assert.equal(malformed.status, 400)
  assert.equal(malformed.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await malformed.json(), {
    code: 'INVALID_PREVIEW', message: 'A valid synthetic preview request is required.',
  })
  assert.equal((await request({ ...body, extra: 'x'.repeat(2048) }, 'a', 'fixture-workspace', undefined, alias)).status, 413)
  assert.equal((await request(body, 'a', 'fixture-workspace', gzipSync(JSON.stringify(body)), alias, { 'Content-Encoding': 'gzip' })).status, 415)
  assert.equal((await request(body, 'a', 'fixture-workspace', 'version=1', alias, { 'Content-Type': 'application/x-www-form-urlencoded' })).status, 415)

  const first = await request()
  const repeat = await request()
  assert.equal(first.status, 200)
  assert.equal(repeat.status, 200)
  assert.equal(first.headers.get('cache-control'), 'no-store')
  const response = await first.json()
  assert.deepEqual(response, await repeat.json())
  assert.deepEqual(response, {
    success: true,
    data: {
      version: 1, mode: 'synthetic', specialist: 'accountant', capability: 'invoice-reconciliation',
      status: 'review-required',
      amounts: { currency: 'MVR', invoiceMinor: 10000, paymentMinor: 7500, differenceMinor: 2500 },
      findings: ['PARTIAL_PAYMENT'], unresolvedIssues: ['REMAINING_BALANCE'],
    },
  })
  const overpaidRequest = { ...body, scenario: 'overpaid' }
  const overpaid = await request(overpaidRequest)
  assert.equal(overpaid.status, 200)
  const overpaidData = await overpaid.json()
  assert.deepEqual(overpaidData, {
    success: true,
    data: {
      version: 1, mode: 'synthetic', specialist: 'accountant', capability: 'invoice-reconciliation',
      status: 'review-required',
      amounts: { currency: 'MVR', invoiceMinor: 10000, paymentMinor: 12500, differenceMinor: 0, excessMinor: 2500 },
      findings: ['OVERPAYMENT'], unresolvedIssues: ['UNALLOCATED_EXCESS'],
    },
  })
  assert.deepEqual(await (await request(overpaidRequest)).json(), overpaidData)

  const research = {
    ...body, specialist: 'researcher', capability: 'research-summary',
    scenario: 'fictional-pilot-review', sourceVersion: 1,
  }
  const researchResponse = await request(research)
  assert.equal(researchResponse.status, 200)
  assert.equal(researchResponse.headers.get('cache-control'), 'no-store')
  const researchData = await researchResponse.json()
  assert.deepEqual(researchData, {
    success: true,
    data: {
      version: 1, mode: 'synthetic', specialist: 'researcher', capability: 'research-summary',
      status: 'review-required', sourceVersion: 1,
      sources: [
        { id: 'fixture-pilot-report', title: 'Fictional queue pilot report' },
        { id: 'fixture-scope-note', title: 'Fictional pilot scope note' },
      ],
      findings: [{
        code: 'PILOT_OBSERVATION', sourceId: 'fixture-pilot-report',
        summary: 'The fictional pilot reports shorter queue times for one test shift.',
      }],
      unresolvedIssues: [{
        code: 'REPLICATION_NEEDED', sourceId: 'fixture-scope-note',
        summary: 'One fictional shift is not enough to establish a repeatable effect.',
      }],
    },
  })
  assert.deepEqual(await (await request(research)).json(), researchData)
  assert.equal((await request(research, null)).status, 401)
  assert.equal((await request(research, 'b')).status, 403)
  assert.equal((await request({ ...research, client: 'fixture-client-b' }, 'a')).status, 403)
  assert.equal((await request(research, 'a', 'other-member-workspace')).status, 403)
  assert.equal((await request({ ...research, client: 'fixture-client-b' }, 'b')).status, 200)
  for (const invalid of [
    { ...research, sourceVersion: 2 },
    { ...research, sourceVersion: undefined },
    { ...research, scenario: 'do-not-echo-research' },
    { ...research, query: 'do-not-echo-research' },
    { ...research, capability: 'invoice-reconciliation' },
    { ...research, specialist: 'tax-specialist' },
  ]) {
    const denied = await request(invalid)
    assert.equal(denied.status, 400)
    assert.doesNotMatch(await denied.text(), /do-not-echo/)
  }
  const failure = await request({ ...body, scenario: 'invalid' })
  assert.equal(failure.status, 422)
  assert.deepEqual(await failure.json(), {
    code: 'PREVIEW_UNAVAILABLE', message: 'The synthetic preview could not be prepared.',
  })
})
