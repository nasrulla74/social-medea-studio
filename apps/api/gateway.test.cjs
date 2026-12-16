require('reflect-metadata')
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { Module, UnauthorizedException } = require('@nestjs/common')
const { NestFactory } = require('@nestjs/core')
const { NexusGatewayController } = require('./dist/gateway/nexus-gateway.controller')
const { AuthService } = require('./dist/auth/auth.service')
const { DatabaseService } = require('./dist/database/database.service')

test('Gateway specialist discovery requires authentication and active workspace access over HTTP', async (t) => {
  const membershipLookups = []
  class GatewayTestModule {}
  Module({
    controllers: [NexusGatewayController],
    providers: [
      { provide: AuthService, useValue: {
        authenticate: async (header) => {
          if (header === 'Bearer synthetic-a') return { sub: 'user-a' }
          if (header === 'Bearer synthetic-b') return { sub: 'user-b' }
          throw new UnauthorizedException()
        },
      } },
      { provide: DatabaseService, useValue: { workspaceMembership: {
        findUnique: async ({ where: { workspaceId_userId: scope } }) => {
          membershipLookups.push(scope)
          if (scope.workspaceId === 'workspace-b' && scope.userId === 'user-b') {
            return { role: 'owner', isActive: true, workspace: { isActive: true }, user: { isActive: true } }
          }
          if (scope.workspaceId === 'inactive' && scope.userId === 'user-a') {
            return { role: 'viewer', isActive: false, workspace: { isActive: true }, user: { isActive: true } }
          }
          if (scope.workspaceId !== 'workspace-a' || scope.userId !== 'user-a') return null
          return { role: 'viewer', isActive: true, workspace: { isActive: true }, user: { isActive: true } }
        },
      } } },
    ],
  })(GatewayTestModule)
  const app = await NestFactory.create(GatewayTestModule, { logger: false, abortOnError: false })
  t.after(() => app.close())
  app.setGlobalPrefix('api/v1')
  await app.listen(0, '127.0.0.1')
  const url = (await app.getUrl()) + '/api/v1/gateway/specialists'
  const request = (authorization, workspace, method = 'GET') => fetch(url, {
    method,
    headers: {
      ...(authorization ? { Authorization: authorization } : {}),
      ...(workspace ? { 'X-Workspace-Id': workspace } : {}),
    },
  })

  assert.equal((await request(null, 'workspace-a')).status, 401)
  assert.equal((await request('Bearer synthetic-a')).status, 400)
  assert.deepEqual(membershipLookups, [])
  assert.equal((await request('Bearer synthetic-a', 'workspace-b')).status, 403)
  assert.equal((await request('Bearer synthetic-a', 'inactive')).status, 403)
  assert.equal((await request('Bearer synthetic-a', 'workspace-a', 'POST')).status, 404)

  const responseA = await request('Bearer synthetic-a', 'workspace-a')
  assert.equal(responseA.status, 200)
  assert.equal(responseA.headers.get('cache-control'), 'no-store')
  const a = await responseA.json()
  assert.equal(a.success, true)
  assert.equal(a.data.catalogVersion, 1)
  assert.deepEqual(a.data.specialists.map(({ id }) => id), [
    'tax-specialist', 'accountant', 'developer', 'hr-officer', 'xpat-administrator',
    'it-administrator', 'researcher', 'social-media-manager',
  ])
  assert.ok(a.data.specialists.every(role =>
    role.availability === 'catalog-only' &&
    Object.keys(role).sort().join(',') === 'availability,focus,id,name'
  ))
  const responseB = await request('Bearer synthetic-b', 'workspace-b')
  assert.equal(responseB.status, 200)
  assert.deepEqual((await responseB.json()).data, a.data)
  assert.deepEqual(membershipLookups, [
    { workspaceId: 'workspace-b', userId: 'user-a' },
    { workspaceId: 'inactive', userId: 'user-a' },
    { workspaceId: 'workspace-a', userId: 'user-a' },
    { workspaceId: 'workspace-b', userId: 'user-b' },
  ])
})
