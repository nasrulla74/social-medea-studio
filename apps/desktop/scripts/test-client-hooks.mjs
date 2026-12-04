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
let queryClient

async function test(name, callback) {
  await callback()
  passed++

  console.log(`PASS: ${name}`)
}

try {
  const {
    createQueryClient,
  } = await server.ssrLoadModule(
    '/src/lib/query/index.ts'
  )

  const {
    createClientQueryOptions,
  } = await server.ssrLoadModule(
    '/src/features/clients/hooks/client-query-options.ts'
  )

  const {
    invalidateClientLists,
    invalidateClientStatistics,
    invalidateClientDetails,
    invalidateClientData,
    invalidateAllClients,
  } = await server.ssrLoadModule(
    '/src/features/clients/hooks/client-cache.ts'
  )

  const {
    MockClientService,
  } = await server.ssrLoadModule(
    '/src/features/clients/services/mock-client.service.ts'
  )

  const {
    clientQueryKeys,
  } = await server.ssrLoadModule(
    '/src/features/clients/constants/client-query-keys.ts'
  )

  const {
    MOCK_WORKSPACE_ID,
  } = await server.ssrLoadModule(
    '/src/features/clients/mocks/mock-config.ts'
  )

  queryClient = createQueryClient()

  queryClient.setDefaultOptions({
    queries: {
      ...queryClient.getDefaultOptions().queries,
      retry: false,
    },
  })

  const service = new MockClientService()

  const queries =
    createClientQueryOptions(service)

  const workspace = MOCK_WORKSPACE_ID

  const firstId = 'client-demo-001'
  const secondId = 'client-demo-002'

  const listKey = clientQueryKeys.list(workspace)

  const statsKey =
    clientQueryKeys.statistics(workspace)

  const detailKey =
    clientQueryKeys.detail(workspace, firstId)

  const overviewKey =
    clientQueryKeys.overview(workspace, firstId)

  await test('Fetch client directory', async () => {
    const result = await queryClient.fetchQuery(
      queries.list()
    )

    assert.equal(result.items.length, 25)
    assert.equal(result.meta.totalItems, 27)
  })

  await test('Fetch second page', async () => {
    const result = await queryClient.fetchQuery(
      queries.list({ page: 2 })
    )

    assert.equal(result.items.length, 2)
  })

  await test('Fetch filtered clients', async () => {
    const result = await queryClient.fetchQuery(
      queries.list({
        statuses: ['active'],
      })
    )

    assert.equal(result.meta.totalItems, 18)
  })

  await test('Fetch client details', async () => {
    const client = await queryClient.fetchQuery(
      queries.detail(firstId)
    )

    assert.equal(
      client.name,
      'Ocean Pearl Resort'
    )
  })

  await test('Fetch client overview', async () => {
    const result = await queryClient.fetchQuery(
      queries.overview(firstId)
    )

    assert.equal(result.counts.contacts, 1)
    assert.equal(result.counts.brands, 1)
    assert.equal(result.counts.socialAccounts, 2)
  })

  await test('Fetch client statistics', async () => {
    const result = await queryClient.fetchQuery(
      queries.statistics()
    )

    assert.equal(result.totalClients, 30)
  })

  await test('Disable empty detail identifier', () => {
    assert.equal(
      queries.detail('').enabled,
      false
    )

    assert.equal(
      queries.overview('').enabled,
      false
    )
  })

  await test('Propagate missing client errors', async () => {
    await assert.rejects(
      queryClient.fetchQuery(
        queries.detail('missing-client')
      ),

      { code: 'NOT_FOUND' }
    )
  })

  await test('Invalidate directory cache', async () => {
    await invalidateClientLists(queryClient)

    assert.equal(
      queryClient.getQueryState(listKey)
        .isInvalidated,

      true
    )
  })

  await test('Invalidate statistics cache', async () => {
    await invalidateClientStatistics(
      queryClient
    )

    assert.equal(
      queryClient.getQueryState(statsKey)
        .isInvalidated,

      true
    )
  })

  await test('Invalidate detail and overview', async () => {
    await invalidateClientDetails(
      queryClient,
      firstId
    )

    for (const key of [
      detailKey,
      overviewKey,
    ]) {
      assert.equal(
        queryClient.getQueryState(key)
          .isInvalidated,

        true
      )
    }
  })

  await test('Preserve unrelated client cache', async () => {
    await queryClient.fetchQuery(
      queries.detail(secondId)
    )

    await invalidateClientDetails(
      queryClient,
      firstId
    )

    assert.equal(
      queryClient.getQueryState(
        clientQueryKeys.detail(
          workspace,
          secondId
        )
      ).isInvalidated,

      false
    )
  })

  let createdId

  await test('Refresh after client creation', async () => {
    const client = await service.create({
      name: 'Hook Test Client',
    })

    createdId = client.id

    await invalidateClientData(queryClient)

    const result = await queryClient.fetchQuery(
      queries.list()
    )

    assert.equal(result.meta.totalItems, 28)
  })

  await test('Refresh statistics after creation', async () => {
    const result = await queryClient.fetchQuery(
      queries.statistics()
    )

    assert.equal(result.totalClients, 31)
    assert.equal(result.byStatus.lead, 3)
  })

  await test('Refresh after client update', async () => {
    await queryClient.fetchQuery(
      queries.detail(createdId)
    )

    await service.update(createdId, {
      name: 'Updated Hook Client',
    })

    await invalidateClientData(
      queryClient,
      createdId
    )

    const result = await queryClient.fetchQuery(
      queries.detail(createdId)
    )

    assert.equal(
      result.name,
      'Updated Hook Client'
    )
  })

  await test('Refresh after status change', async () => {
    await service.updateStatus(
      createdId,
      { status: 'active' }
    )

    await invalidateClientData(
      queryClient,
      createdId
    )

    const result = await queryClient.fetchQuery(
      queries.statistics()
    )

    assert.equal(result.byStatus.active, 19)
  })

  await test('Refresh after archive', async () => {
    await service.archive(createdId)

    await invalidateClientData(
      queryClient,
      createdId
    )

    const result = await queryClient.fetchQuery(
      queries.list()
    )

    assert.equal(result.meta.totalItems, 27)
  })

  await test('Refresh after restore', async () => {
    await service.restore(createdId, {
      status: 'active',
    })

    await invalidateClientData(
      queryClient,
      createdId
    )

    const result = await queryClient.fetchQuery(
      queries.list()
    )

    assert.equal(result.meta.totalItems, 28)
  })

  await test('Preserve other workspace cache', async () => {
    const otherKey =
      clientQueryKeys.statistics(
        'workspace-other'
      )

    queryClient.setQueryData(otherKey, {
      totalClients: 100,
    })

    await invalidateAllClients(queryClient)

    assert.equal(
      queryClient.getQueryState(otherKey)
        .isInvalidated,

      false
    )
  })

  await test('Invalidate entire client workspace', async () => {
    await invalidateAllClients(queryClient)

    const cachedQueries =
      queryClient.getQueryCache().findAll({
        queryKey:
          clientQueryKeys.workspace(workspace),
      })

    assert.ok(cachedQueries.length > 0)

    for (const query of cachedQueries) {
      assert.equal(
        query.state.isInvalidated,
        true
      )
    }
  })

  console.log(
    `\nAll ${passed} client query integration checks passed.`
  )
} finally {
  queryClient?.clear()

  await server.close()
}
