import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,

  resolve: {
    alias: {
      '@': resolve(process.cwd(), 'src'),
    },
  },
  server: {
    middlewareMode: true,
    watch: null,
  },
  appType: 'custom',
})

let passed = 0

async function test(name, callback) {
  await callback()
  passed++
  console.log(`PASS: ${name}`)
}

try {
  const { MockClientService } =
    await server.ssrLoadModule(
      '/src/features/clients/services/mock-client.service.ts'
    )

  const service = new MockClientService()

  await test('Default directory pagination', async () => {
    const result = await service.list()

    assert.equal(result.items.length, 25)
    assert.equal(result.meta.totalItems, 27)
    assert.equal(result.meta.totalPages, 2)
    assert.equal(result.meta.hasNextPage, true)
  })

  await test('Second page', async () => {
    const result = await service.list({ page: 2 })

    assert.equal(result.items.length, 2)
    assert.equal(result.meta.hasNextPage, false)
    assert.equal(result.meta.hasPreviousPage, true)
  })

  await test('Include archived clients', async () => {
    const result = await service.list({
      includeArchived: true,
      pageSize: 100,
    })

    assert.equal(result.meta.totalItems, 30)
  })

  await test('Search by client name', async () => {
    const result = await service.list({
      search: 'ocean pearl',
    })

    assert.equal(result.items.length, 1)
    assert.equal(
      result.items[0].name,
      'Ocean Pearl Resort'
    )
  })

  await test('Search by client code', async () => {
    const result = await service.list({
      search: 'CL-00001',
    })

    assert.equal(result.items.length, 1)
  })

  await test('Filter active clients', async () => {
    const result = await service.list({
      statuses: ['active'],
    })

    assert.equal(result.meta.totalItems, 18)
  })

  await test('Filter multiple statuses', async () => {
    const result = await service.list({
      statuses: ['lead', 'onboarding'],
    })

    assert.equal(result.meta.totalItems, 6)
  })

  await test('Filter hospitality clients', async () => {
    const result = await service.list({
      industries: ['hospitality'],
    })

    assert.equal(result.meta.totalItems, 3)
  })

  await test('Combine filters', async () => {
    const result = await service.list({
      industries: ['hospitality'],
      statuses: ['active'],
    })

    assert.equal(result.meta.totalItems, 2)
  })

  await test('Filter client type', async () => {
    const result = await service.list({
      types: ['nonprofit'],
    })

    assert.equal(result.meta.totalItems, 1)
  })

  await test('Sort ascending by code', async () => {
    const result = await service.list({
      sortBy: 'code',
      sortDirection: 'asc',
    })

    assert.equal(
      result.items[0].code,
      'CL-00001'
    )
  })

  await test('Sort descending by code', async () => {
    const result = await service.list({
      sortBy: 'code',
      sortDirection: 'desc',
    })

    assert.equal(
      result.items[0].code,
      'CL-00027'
    )
  })

  await test('Empty search results', async () => {
    const result = await service.list({
      search: 'nonexistent-client-xyz',
    })

    assert.equal(result.items.length, 0)
    assert.equal(result.meta.totalItems, 0)
  })

  await test('Reject invalid pagination', async () => {
    await assert.rejects(
      service.list({ page: 0 }),
      { code: 'VALIDATION_ERROR' }
    )
  })

  await test('Get client details', async () => {
    const client = await service.getById(
      'client-demo-001'
    )

    assert.equal(client.name, 'Ocean Pearl Resort')
  })

  await test('Reject unknown client', async () => {
    await assert.rejects(
      service.getById('missing-client'),
      { code: 'NOT_FOUND' }
    )
  })

  await test('Get client overview', async () => {
    const result = await service.getOverview(
      'client-demo-001'
    )

    assert.equal(result.counts.contacts, 1)
    assert.equal(result.counts.brands, 1)
    assert.equal(result.counts.socialAccounts, 2)
    assert.equal(result.counts.activeServices, 1)
    assert.ok(result.primaryContact)
    assert.ok(result.primaryBrand)
  })

  await test('Initial statistics', async () => {
    const result = await service.getStatistics()

    assert.equal(result.totalClients, 30)
    assert.equal(result.byStatus.active, 18)
    assert.equal(result.totalBrands, 27)
  })

  let createdId

  await test('Create client with defaults', async () => {
    const client = await service.create({
      name: '  Demo New Client  ',
      email: 'new@example.com',
    })

    createdId = client.id

    assert.equal(client.name, 'Demo New Client')
    assert.equal(client.status, 'lead')
    assert.equal(client.type, 'business')
    assert.equal(client.code, 'CL-00031')
    assert.equal(client.currencyCode, 'MVR')
    assert.equal(client.archivedAt, null)
  })

  await test('Statistics update after creation', async () => {
    const result = await service.getStatistics()

    assert.equal(result.totalClients, 31)
    assert.equal(result.byStatus.lead, 3)
  })

  await test('Reject invalid client creation', async () => {
    await assert.rejects(
      service.create({ name: '' }),
      { code: 'VALIDATION_ERROR' }
    )
  })

  await test('Reject protected fields', async () => {
    await assert.rejects(
      service.create({
        name: 'Unauthorized Client',
        workspaceId: 'other-workspace',
      }),
      { code: 'VALIDATION_ERROR' }
    )
  })

  await test('Reject invalid account manager', async () => {
    await assert.rejects(
      service.update(createdId, {
        accountManagerId: 'missing-user',
      }),
      { code: 'VALIDATION_ERROR' }
    )
  })

  await test('Update client', async () => {
    const client = await service.update(createdId, {
      name: 'Updated Demo Client',
      industry: 'technology',
    })

    assert.equal(client.name, 'Updated Demo Client')
    assert.equal(client.industry, 'technology')
    assert.equal(client.code, 'CL-00031')
    assert.equal(client.email, 'new@example.com')
  })

  await test('Clear nullable field', async () => {
    const client = await service.update(createdId, {
      email: '',
    })

    assert.equal(client.email, null)
  })

  await test('Change client status', async () => {
    const client = await service.updateStatus(
      createdId,
      { status: 'active' }
    )

    assert.equal(client.status, 'active')
  })

  await test('Reject direct archive status change', async () => {
    await assert.rejects(
      service.updateStatus(createdId, {
        status: 'archived',
      }),
      { code: 'VALIDATION_ERROR' }
    )
  })

  await test('Archive client', async () => {
    const client = await service.archive(createdId)

    assert.equal(client.status, 'archived')
    assert.ok(client.archivedAt)
    assert.ok(client.archivedBy)
  })

  await test('Hide archived client from directory', async () => {
    const result = await service.list({
      search: 'Updated Demo Client',
    })

    assert.equal(result.items.length, 0)
  })

  await test('Reject editing archived client', async () => {
    await assert.rejects(
      service.update(createdId, {
        name: 'Not Allowed',
      }),
      { code: 'RESOURCE_ARCHIVED' }
    )
  })

  await test('Restore client', async () => {
    const client = await service.restore(createdId, {
      status: 'active',
    })

    assert.equal(client.status, 'active')
    assert.equal(client.archivedAt, null)
    assert.equal(client.archivedBy, null)
  })

  await test('Reject restoring non-archived client', async () => {
    await assert.rejects(
      service.restore(createdId, {
        status: 'active',
      }),
      { code: 'INVALID_STATUS_TRANSITION' }
    )
  })

  await test('Protect internal data from mutation', async () => {
    const client = await service.getById(createdId)

    client.name = 'External Mutation'

    const original = await service.getById(createdId)

    assert.equal(
      original.name,
      'Updated Demo Client'
    )
  })

  await test('Archive excludes related statistics', async () => {
    const before = await service.getStatistics()

    await service.archive('client-demo-001')

    const after = await service.getStatistics()

    assert.equal(
      after.totalBrands,
      before.totalBrands - 1
    )

    assert.equal(
      after.totalContacts,
      before.totalContacts - 1
    )

    assert.equal(
      after.totalSocialAccounts,
      before.totalSocialAccounts - 2
    )

    await service.restore('client-demo-001', {
      status: 'active',
    })

    const restored = await service.getStatistics()

    assert.deepEqual(restored, before)
  })

  await test('Independent mock service instances', async () => {
    const fresh = new MockClientService()

    const result = await fresh.getStatistics()

    assert.equal(result.totalClients, 30)
  })

  console.log(`\nAll ${passed} service checks passed.`)
} finally {
  await server.close()
}
