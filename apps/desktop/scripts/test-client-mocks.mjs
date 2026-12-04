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

function test(name, callback) {
  callback()
  passed++
  console.log(`PASS: ${name}`)
}

try {
  const {
    MOCK_WORKSPACE_ID,
    MOCK_CLIENTS,
    MOCK_CONTACTS,
    MOCK_BRANDS,
    MOCK_SERVICE_CATALOG,
    MOCK_CLIENT_SERVICES,
    MOCK_SOCIAL_ACCOUNTS,
    MOCK_CLIENT_DIRECTORY,
    MOCK_CLIENT_STATISTICS,
  } = await server.ssrLoadModule(
    '/src/features/clients/mocks/index.ts'
  )

  const entities = [
    ...MOCK_CLIENTS,
    ...MOCK_CONTACTS,
    ...MOCK_BRANDS,
    ...MOCK_SERVICE_CATALOG,
    ...MOCK_CLIENT_SERVICES,
    ...MOCK_SOCIAL_ACCOUNTS,
  ]

  test('Expected record counts', () => {
    assert.equal(MOCK_CLIENTS.length, 30)
    assert.equal(MOCK_CONTACTS.length, 30)
    assert.equal(MOCK_BRANDS.length, 27)
    assert.equal(MOCK_SERVICE_CATALOG.length, 3)
    assert.equal(MOCK_CLIENT_SERVICES.length, 18)
    assert.equal(MOCK_SOCIAL_ACCOUNTS.length, 54)
  })

  test('Unique entity identifiers', () => {
    assert.equal(
      new Set(entities.map((item) => item.id)).size,
      entities.length
    )
  })

  test('Unique client codes', () => {
    assert.equal(
      new Set(MOCK_CLIENTS.map((item) => item.code)).size,
      MOCK_CLIENTS.length
    )
  })

  test('Workspace consistency', () => {
    for (const entity of entities) {
      assert.equal(
        entity.workspaceId,
        MOCK_WORKSPACE_ID
      )
    }
  })

  test('Valid contact relationships', () => {
    for (const contact of MOCK_CONTACTS) {
      assert.ok(
        MOCK_CLIENTS.some(
          (client) => client.id === contact.clientId
        )
      )
    }
  })

  test('Primary contact uniqueness', () => {
    for (const client of MOCK_CLIENTS) {
      const contacts = MOCK_CONTACTS.filter(
        (contact) =>
          contact.clientId === client.id &&
          contact.isPrimary &&
          contact.isActive
      )

      assert.equal(
        contacts.length,
        client.status === 'archived' ? 0 : 1
      )
    }
  })

  test('Valid brand relationships', () => {
    for (const brand of MOCK_BRANDS) {
      assert.ok(
        MOCK_CLIENTS.some(
          (client) => client.id === brand.clientId
        )
      )
    }
  })

  test('Primary brand uniqueness', () => {
    for (const client of MOCK_CLIENTS) {
      const brands = MOCK_BRANDS.filter(
        (brand) =>
          brand.clientId === client.id &&
          brand.isPrimary
      )

      assert.equal(
        brands.length,
        client.status === 'archived' ? 0 : 1
      )
    }
  })

  test('Valid social account relationships', () => {
    for (const account of MOCK_SOCIAL_ACCOUNTS) {
      const brand = MOCK_BRANDS.find(
        (item) => item.id === account.brandId
      )

      assert.ok(brand)

      assert.equal(
        account.clientId,
        brand.clientId
      )
    }
  })

  test('Valid service relationships', () => {
    for (const agreement of MOCK_CLIENT_SERVICES) {
      assert.ok(
        MOCK_SERVICE_CATALOG.some(
          (service) =>
            service.id === agreement.serviceId
        )
      )

      assert.ok(
        MOCK_CLIENTS.some(
          (client) =>
            client.id === agreement.clientId
        )
      )

      const brand = MOCK_BRANDS.find(
        (item) => item.id === agreement.brandId
      )

      assert.ok(brand)

      assert.equal(
        brand.clientId,
        agreement.clientId
      )
    }
  })

  test('Client archive consistency', () => {
    for (const client of MOCK_CLIENTS) {
      assert.equal(
        client.status === 'archived',
        client.archivedAt !== null
      )

      assert.equal(
        client.archivedAt === null,
        client.archivedBy === null
      )
    }
  })

  test('Publishing disabled for mock accounts', () => {
    for (const account of MOCK_SOCIAL_ACCOUNTS) {
      assert.equal(account.publishingEnabled, false)
      assert.equal(account.capabilities.canPublish, false)
      assert.equal(account.connection.provider, 'manual')
      assert.equal(account.connection.status, 'not_connected')
      assert.equal(account.platformAccountId, null)
    }
  })

  test('Directory record count', () => {
    assert.equal(MOCK_CLIENT_DIRECTORY.length, 30)
  })

  test('Directory relationship counts', () => {
    const totals = MOCK_CLIENT_DIRECTORY.reduce(
      (result, client) => ({
        brands: result.brands + client.brandCount,
        contacts: result.contacts + client.contactCount,
        socialAccounts:
          result.socialAccounts + client.socialAccountCount,
        activeServices:
          result.activeServices + client.activeServiceCount,
      }),
      {
        brands: 0,
        contacts: 0,
        socialAccounts: 0,
        activeServices: 0,
      }
    )

    assert.deepEqual(totals, {
      brands: 27,
      contacts: 27,
      socialAccounts: 54,
      activeServices: 18,
    })
  })

  test('Client status distribution', () => {
    assert.deepEqual(
      MOCK_CLIENT_STATISTICS.byStatus,
      {
        lead: 2,
        onboarding: 4,
        active: 18,
        on_hold: 2,
        inactive: 1,
        archived: 3,
      }
    )
  })

  test('Statistics totals', () => {
    assert.equal(
      MOCK_CLIENT_STATISTICS.totalClients,
      30
    )

    assert.equal(
      MOCK_CLIENT_STATISTICS.totalBrands,
      27
    )

    assert.equal(
      MOCK_CLIENT_STATISTICS.totalContacts,
      27
    )

    assert.equal(
      MOCK_CLIENT_STATISTICS.totalSocialAccounts,
      54
    )

    assert.equal(
      MOCK_CLIENT_STATISTICS.totalActiveServices,
      18
    )
  })

  test('Default pagination dataset', () => {
    const visible = MOCK_CLIENT_DIRECTORY.filter(
      (client) => client.status !== 'archived'
    )

    assert.equal(visible.length, 27)
    assert.equal(visible.slice(0, 25).length, 25)
    assert.equal(visible.slice(25, 50).length, 2)
  })

  console.table({
    clients: MOCK_CLIENTS.length,
    contacts: MOCK_CONTACTS.length,
    brands: MOCK_BRANDS.length,
    serviceCatalog: MOCK_SERVICE_CATALOG.length,
    clientServices: MOCK_CLIENT_SERVICES.length,
    socialAccounts: MOCK_SOCIAL_ACCOUNTS.length,
  })

  console.log(`\nAll ${passed} mock data checks passed.`)
} finally {
  await server.close()
}
