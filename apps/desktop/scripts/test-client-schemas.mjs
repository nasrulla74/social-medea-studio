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
    createClientSchema,
    updateClientSchema,
    clientListQuerySchema,
    updateClientStatusSchema,
    archiveClientSchema,
    restoreClientSchema,
    clientAddressSchema,
  } = await server.ssrLoadModule(
    '/src/features/clients/schemas/index.ts'
  )

  test('Accept valid client', () => {
    const result = createClientSchema.safeParse({
      name: 'Ocean Resort',
      type: 'business',
      industry: 'hospitality',
      email: 'info@example.com',
      phone: '+960 777 1234',
      website: 'https://example.com',
      currencyCode: 'MVR',
      timezone: 'Indian/Maldives',
      languageCode: 'en',
    })

    assert.equal(result.success, true)
  })

  test('Reject missing name', () => {
    assert.equal(
      createClientSchema.safeParse({}).success,
      false
    )
  })

  test('Reject blank name', () => {
    assert.equal(
      createClientSchema.safeParse({
        name: '   ',
      }).success,
      false
    )
  })

  test('Trim client name', () => {
    const result = createClientSchema.parse({
      name: '  Ocean Resort  ',
    })

    assert.equal(result.name, 'Ocean Resort')
  })

  test('Normalize empty optional fields', () => {
    const result = createClientSchema.parse({
      name: 'Ocean Resort',
      email: '',
      phone: '   ',
      legalName: '',
    })

    assert.equal(result.email, null)
    assert.equal(result.phone, null)
    assert.equal(result.legalName, null)
  })

  test('Reject invalid email', () => {
    assert.equal(
      createClientSchema.safeParse({
        name: 'Ocean Resort',
        email: 'invalid-email',
      }).success,
      false
    )
  })

  test('Reject invalid phone', () => {
    assert.equal(
      createClientSchema.safeParse({
        name: 'Ocean Resort',
        phone: 'invalid-phone',
      }).success,
      false
    )
  })

  test('Reject unsafe website protocol', () => {
    assert.equal(
      createClientSchema.safeParse({
        name: 'Ocean Resort',
        website: 'javascript:alert(1)',
      }).success,
      false
    )
  })

  test('Reject invalid classification', () => {
    assert.equal(
      createClientSchema.safeParse({
        name: 'Ocean Resort',
        type: 'invalid-type',
      }).success,
      false
    )
  })

  test('Reject protected properties', () => {
    for (const field of [
      'id',
      'workspaceId',
      'createdBy',
      'status',
      'archivedAt',
    ]) {
      assert.equal(
        createClientSchema.safeParse({
          name: 'Ocean Resort',
          [field]: 'unauthorized',
        }).success,
        false
      )
    }
  })

  test('Normalize currency code', () => {
    const result = createClientSchema.parse({
      name: 'Ocean Resort',
      currencyCode: 'mvr',
    })

    assert.equal(result.currencyCode, 'MVR')
  })

  test('Reject invalid timezone', () => {
    assert.equal(
      createClientSchema.safeParse({
        name: 'Ocean Resort',
        timezone: 'Invalid/Timezone',
      }).success,
      false
    )
  })

  test('Validate calendar dates', () => {
    assert.equal(
      createClientSchema.safeParse({
        name: 'Ocean Resort',
        onboardingDate: '2026-02-30',
      }).success,
      false
    )

    assert.equal(
      createClientSchema.safeParse({
        name: 'Ocean Resort',
        onboardingDate: '2028-02-29',
      }).success,
      true
    )
  })

  test('Remove duplicate tags', () => {
    const result = createClientSchema.parse({
      name: 'Ocean Resort',
      tags: [' tourism ', 'tourism', 'premium'],
    })

    assert.deepEqual(
      result.tags,
      ['tourism', 'premium']
    )
  })

  test('Reject excessive tags', () => {
    assert.equal(
      createClientSchema.safeParse({
        name: 'Ocean Resort',
        tags: Array.from(
          { length: 21 },
          (_, i) => `tag-${i}`
        ),
      }).success,
      false
    )
  })

  test('Accept partial update', () => {
    assert.equal(
      updateClientSchema.safeParse({
        email: 'updated@example.com',
      }).success,
      true
    )
  })

  test('Reject empty update', () => {
    assert.equal(
      updateClientSchema.safeParse({}).success,
      false
    )
  })

  test('Reject protected update properties', () => {
    assert.equal(
      updateClientSchema.safeParse({
        name: 'Updated Client',
        workspaceId: 'other-workspace',
      }).success,
      false
    )
  })

  test('Apply directory query defaults', () => {
    const result = clientListQuerySchema.parse({})

    assert.equal(result.page, 1)
    assert.equal(result.pageSize, 25)
    assert.equal(result.sortBy, 'name')
    assert.equal(result.sortDirection, 'asc')
    assert.equal(result.includeArchived, false)
  })

  test('Reject invalid pagination', () => {
    assert.equal(
      clientListQuerySchema.safeParse({
        page: 0,
        pageSize: 1000,
      }).success,
      false
    )
  })

  test('Reject invalid sorting field', () => {
    assert.equal(
      clientListQuerySchema.safeParse({
        sortBy: 'invalid-field',
      }).success,
      false
    )
  })

  test('Validate lifecycle operations', () => {
    assert.equal(
      updateClientStatusSchema.safeParse({
        status: 'active',
      }).success,
      true
    )

    assert.equal(
      updateClientStatusSchema.safeParse({
        status: 'archived',
      }).success,
      false
    )

    assert.equal(
      archiveClientSchema.safeParse({
        reason: 'Contract completed',
      }).success,
      true
    )

    assert.equal(
      restoreClientSchema.safeParse({
        status: 'active',
      }).success,
      true
    )
  })

  test('Normalize address values', () => {
    const result = clientAddressSchema.parse({
      addressLine1: 'Beach Road',
      addressLine2: '',
      city: 'Maafushi',
      state: 'Kaafu',
      postalCode: '',
      countryCode: 'mv',
    })

    assert.equal(result.countryCode, 'MV')
    assert.equal(result.addressLine2, null)
    assert.equal(result.postalCode, null)
  })

  console.log(`\nAll ${passed} schema checks passed.`)
} finally {
  await server.close()
}
