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
    QUERY_CONFIG,
    shouldRetryQuery,
    getQueryRetryDelay,
  } = await server.ssrLoadModule(
    '/src/lib/query/index.ts'
  )

  const { clientQueryKeys } =
    await server.ssrLoadModule(
      '/src/features/clients/constants/client-query-keys.ts'
    )

  const { ClientServiceError } =
    await server.ssrLoadModule(
      '/src/features/clients/services/client-service.error.ts'
    )

  const { MockClientService } =
    await server.ssrLoadModule(
      '/src/features/clients/services/mock-client.service.ts'
    )

  queryClient = createQueryClient()

  const workspace = 'workspace-demo-001'

  const service = new MockClientService()

  await test('Global query defaults', () => {
    const defaults = queryClient.getDefaultOptions()

    assert.equal(
      defaults.queries.staleTime,
      60000
    )

    assert.equal(
      defaults.queries.gcTime,
      600000
    )

    assert.equal(
      defaults.queries.refetchOnWindowFocus,
      false
    )

    assert.equal(
      defaults.queries.refetchOnReconnect,
      true
    )

    assert.equal(
      defaults.mutations.retry,
      false
    )
  })

  await test('Retry temporary errors', () => {
    const error = new Error('Temporary failure')

    assert.equal(
      shouldRetryQuery(0, error),
      true
    )

    assert.equal(
      shouldRetryQuery(1, error),
      true
    )
  })

  await test('Enforce maximum retries', () => {
    assert.equal(
      shouldRetryQuery(
        QUERY_CONFIG.maxRetries,
        new Error('Temporary failure')
      ),
      false
    )
  })

  await test('Do not retry validation errors', () => {
    assert.equal(
      shouldRetryQuery(
        0,
        new ClientServiceError(
          'VALIDATION_ERROR',
          'Invalid input'
        )
      ),
      false
    )
  })

  await test('Do not retry authorization errors', () => {
    for (const code of [
      'UNAUTHENTICATED',
      'FORBIDDEN',
    ]) {
      assert.equal(
        shouldRetryQuery(
          0,
          new ClientServiceError(
            code,
            'Access denied'
          )
        ),
        false
      )
    }
  })

  await test('Do not retry missing resources', () => {
    assert.equal(
      shouldRetryQuery(
        0,
        new ClientServiceError(
          'NOT_FOUND',
          'Client not found'
        )
      ),
      false
    )
  })

  await test('Do not retry cancelled requests', () => {
    const error = new Error('Cancelled')

    error.name = 'AbortError'

    assert.equal(
      shouldRetryQuery(0, error),
      false
    )
  })

  await test('Exponential retry delay', () => {
    assert.equal(getQueryRetryDelay(0), 1000)
    assert.equal(getQueryRetryDelay(1), 2000)
    assert.equal(getQueryRetryDelay(2), 4000)
    assert.equal(getQueryRetryDelay(10), 30000)
  })

  await test('Normalize default query keys', () => {
    assert.deepEqual(
      clientQueryKeys.list(workspace),

      clientQueryKeys.list(workspace, {
        page: 1,
        pageSize: 25,
        sortBy: 'name',
        sortDirection: 'asc',
        includeArchived: false,
      })
    )
  })

  await test('Normalize filter ordering', () => {
    assert.deepEqual(
      clientQueryKeys.list(workspace, {
        statuses: ['active', 'lead'],
      }),

      clientQueryKeys.list(workspace, {
        statuses: ['lead', 'active'],
      })
    )
  })

  await test('Normalize empty filters', () => {
    assert.deepEqual(
      clientQueryKeys.list(workspace),

      clientQueryKeys.list(workspace, {
        statuses: [],
        types: [],
        industries: [],
        tags: [],
        search: '   ',
      })
    )
  })

  await test('Separate pagination keys', () => {
    assert.notDeepEqual(
      clientQueryKeys.list(workspace, {
        page: 1,
      }),

      clientQueryKeys.list(workspace, {
        page: 2,
      })
    )
  })

  await test('Separate workspace keys', () => {
    assert.notDeepEqual(
      clientQueryKeys.list('workspace-a'),
      clientQueryKeys.list('workspace-b')
    )
  })

  await test('Fetch client data through query cache', async () => {
    const result = await queryClient.fetchQuery({
      queryKey: clientQueryKeys.list(workspace),

      queryFn: () => service.list(),
    })

    assert.equal(result.items.length, 25)

    assert.equal(
      result.meta.totalItems,
      27
    )
  })

  await test('Reuse fresh cached data', async () => {
    let calls = 0

    const options = {
      queryKey: clientQueryKeys.list(workspace, {
        page: 2,
      }),

      queryFn: async () => {
        calls++

        return service.list({ page: 2 })
      },
    }

    await queryClient.fetchQuery(options)
    await queryClient.fetchQuery(options)

    assert.equal(calls, 1)
  })

  await test('Deduplicate concurrent queries', async () => {
    let calls = 0

    const options = {
      queryKey: clientQueryKeys.list(workspace, {
        search: 'ocean',
      }),

      queryFn: async () => {
        calls++

        await new Promise(
          (resolve) => setTimeout(resolve, 20)
        )

        return service.list({
          search: 'ocean',
        })
      },
    }

    await Promise.all([
      queryClient.fetchQuery(options),
      queryClient.fetchQuery(options),
    ])

    assert.equal(calls, 1)
  })

  await test('Cache client details and overview', async () => {
    const id = 'client-demo-001'

    await queryClient.fetchQuery({
      queryKey: clientQueryKeys.detail(
        workspace,
        id
      ),

      queryFn: () => service.getById(id),
    })

    await queryClient.fetchQuery({
      queryKey: clientQueryKeys.overview(
        workspace,
        id
      ),

      queryFn: () => service.getOverview(id),
    })

    assert.ok(
      queryClient.getQueryData(
        clientQueryKeys.detail(workspace, id)
      )
    )

    assert.ok(
      queryClient.getQueryData(
        clientQueryKeys.overview(workspace, id)
      )
    )
  })

  await test('Invalidate directory queries', async () => {
    const key = clientQueryKeys.list(workspace)

    await queryClient.invalidateQueries({
      queryKey: clientQueryKeys.lists(workspace),
    })

    assert.equal(
      queryClient.getQueryState(key).isInvalidated,
      true
    )
  })

  await test('Refresh invalidated client data', async () => {
    await service.create({
      name: 'Query Test Client',
    })

    const result = await queryClient.fetchQuery({
      queryKey: clientQueryKeys.list(workspace),

      queryFn: () => service.list(),
    })

    assert.equal(result.meta.totalItems, 28)
  })

  await test('Invalidate detail and overview together', async () => {
    const id = 'client-demo-001'

    await queryClient.invalidateQueries({
      queryKey: clientQueryKeys.detail(
        workspace,
        id
      ),
    })

    for (const key of [
      clientQueryKeys.detail(workspace, id),

      clientQueryKeys.overview(workspace, id),
    ]) {
      assert.equal(
        queryClient.getQueryState(key).isInvalidated,
        true
      )
    }
  })

  await test('Workspace cache isolation', () => {
    const keyA = clientQueryKeys.statistics(
      'workspace-a'
    )

    const keyB = clientQueryKeys.statistics(
      'workspace-b'
    )

    queryClient.setQueryData(keyA, {
      totalClients: 10,
    })

    queryClient.setQueryData(keyB, {
      totalClients: 20,
    })

    assert.deepEqual(
      queryClient.getQueryData(keyA),
      { totalClients: 10 }
    )

    assert.deepEqual(
      queryClient.getQueryData(keyB),
      { totalClients: 20 }
    )
  })

  await test('Clear query cache', () => {
    queryClient.clear()

    assert.equal(
      queryClient.getQueryCache().getAll().length,
      0
    )
  })

  console.log(
    `\nAll ${passed} query configuration checks passed.`
  )
} finally {
  queryClient?.clear()

  await server.close()
}
