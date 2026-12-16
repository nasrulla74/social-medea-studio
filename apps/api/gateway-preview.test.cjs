require('reflect-metadata')
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { Module, UnauthorizedException } = require('@nestjs/common')
const { NestFactory } = require('@nestjs/core')
const { NexusGatewayController } = require('./dist/gateway/nexus-gateway.controller')
const { AuthService } = require('./dist/auth/auth.service')
const { DatabaseService } = require('./dist/database/database.service')

test('Synthetic Accountant preview is gated, client-isolated, deterministic, and safe to repeat', async (t) => {
  const prevEnv = process.env.NODE_ENV
  const prevEnable = process.env.NEXUS_SYNTHETIC_PREVIEW_ENABLED
  t.after(() => {
    if (prevEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevEnv
    if (prevEnable === undefined) delete process.env.NEXUS_SYNTHETIC_PREVIEW_ENABLED
    else process.env.NEXUS_SYNTHETIC_PREVIEW_ENABLED = prevEnable
  })
  process.env.NODE_ENV = 'test'
  delete process.env.NEXUS_SYNTHETIC_PREVIEW_ENABLED
  class PreviewTestModule {}
  Module({
    controllers: [NexusGatewayController],
    providers: [
      { provide: AuthService, useValue: { authenticate: async (header) => {
        if (header === 'Bearer fixture-token-a') return { sub: 'fixture-user-a' }
        if (header === 'Bearer fixture-token-b') return { sub: 'fixture-user-b' }
        throw new UnauthorizedException()
      } } },
      { provide: DatabaseService, useValue: { workspaceMembership: {
        findUnique: async ({ where: { workspaceId_userId: { workspaceId } } }) => {
          if (workspaceId !== 'fixture-workspace' && workspaceId !== 'other-member-workspace') return null
          return { role: 'viewer', isActive: true, workspace: { isActive: true }, user: { isActive: true } }
        },
      } } },
    ],
  })(PreviewTestModule)
  const app = await NestFactory.create(PreviewTestModule, { logger: false, abortOnError: false })
  t.after(() => app.close())
  app.setGlobalPrefix('api/v1')
  await app.listen(0, '127.0.0.1')
  const url = (await app.getUrl()) + '/api/v1/gateway/preview'
  const body = {
    version: 1, mode: 'synthetic', specialist: 'accountant', capability: 'invoice-reconciliation',
    client: 'fixture-client-a', scenario: 'partial',
  }
  const request = (input = body, user = 'a', workspace = 'fixture-workspace', rawJson) => fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(user ? { Authorization: `Bearer fixture-token-${user}` } : {}),
      'X-Workspace-Id': workspace,
    },
    body: rawJson !== undefined ? rawJson : JSON.stringify(input),
  })

  assert.equal((await request()).status, 404)
  process.env.NEXUS_SYNTHETIC_PREVIEW_ENABLED = 'true'
  process.env.NODE_ENV = 'production'
  assert.equal((await request()).status, 404)
  process.env.NODE_ENV = 'development'
  assert.equal((await request()).status, 404)
  process.env.NODE_ENV = 'test'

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
  assert.equal((await request(body, 'a', 'fixture-workspace', '{')).status, 400)
  assert.equal((await request({ ...body, extra: 'x'.repeat(120000) })).status, 413)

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
  const failure = await request({ ...body, scenario: 'invalid' })
  assert.equal(failure.status, 422)
  assert.deepEqual(await failure.json(), {
    code: 'PREVIEW_UNAVAILABLE', message: 'The synthetic preview could not be prepared.',
  })
})
