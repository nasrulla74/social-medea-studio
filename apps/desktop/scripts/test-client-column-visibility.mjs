import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { resolve } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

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
  passed += 1
  console.log(`PASS: ${name}`)
}

try {
  const {
    createDefaultColumnVisibility,
    sanitizeColumnVisibility,
    isClientColumnVisible,
  } = await server.ssrLoadModule(
    '/src/features/clients/utils/client-column-visibility.utils.ts'
  )

  const {
    CLIENT_COLUMN_CONFIG,
    CLIENT_HIDEABLE_COLUMNS,
    CLIENT_COLUMN_WIDTHS,
    CLIENT_COLUMN_STORAGE_KEY,
  } = await server.ssrLoadModule(
    '/src/features/clients/constants/client-columns.config.ts'
  )

  const {
    ClientDirectoryTable,
  } = await server.ssrLoadModule(
    '/src/features/clients/components/directory/ClientDirectoryTable.tsx'
  )

  const {
    MockClientService,
  } = await server.ssrLoadModule(
    '/src/features/clients/services/mock-client.service.ts'
  )

  const service = new MockClientService()
  const data = await service.list()

  function renderTable(visibility = {}) {
    return renderToStaticMarkup(
      createElement(ClientDirectoryTable, {
        clients: data.items,
        columnVisibility: visibility,
      })
    )
  }

  function getHeaderCount(html) {
    return (html.match(/<th\b/g) ?? []).length
  }

  function getCellCount(html) {
    return (html.match(/<td\b/g) ?? []).length
  }

  test('Default visibility is empty', () => {
    assert.deepEqual(
      createDefaultColumnVisibility(),
      {}
    )
  })

  test('All columns visible by default', () => {
    for (const column of CLIENT_COLUMN_CONFIG) {
      assert.equal(
        isClientColumnVisible({}, column.id),
        true
      )
    }
  })

  test('Explicit false hides a column', () => {
    assert.equal(
      isClientColumnVisible(
        { industry: false },
        'industry'
      ),
      false
    )
  })

  test('Explicit true is normalized away', () => {
    assert.deepEqual(
      sanitizeColumnVisibility({ industry: true }),
      {}
    )
  })

  test('Valid hidden columns are preserved', () => {
    assert.deepEqual(
      sanitizeColumnVisibility({
        industry: false,
        brandCount: false,
      }),
      {
        industry: false,
        brandCount: false,
      }
    )
  })

  test('Mandatory Client column is protected', () => {
    assert.deepEqual(
      sanitizeColumnVisibility({ name: false }),
      {}
    )
  })

  test('Mandatory selection column is protected', () => {
    assert.deepEqual(
      sanitizeColumnVisibility({ selection: false }),
      {}
    )
  })

  test('Mandatory Actions column is protected', () => {
    assert.deepEqual(
      sanitizeColumnVisibility({ actions: false }),
      {}
    )
  })

  test('Unknown column IDs are ignored', () => {
    assert.deepEqual(
      sanitizeColumnVisibility({
        unknownColumn: false,
        status: false,
      }),
      { status: false }
    )
  })

  test('Invalid stored values are ignored', () => {
    assert.deepEqual(
      sanitizeColumnVisibility({
        type: 'false',
        industry: 0,
        status: null,
        brandCount: false,
      }),
      { brandCount: false }
    )
  })

  test('Malformed preferences restore defaults', () => {
    for (const value of [
      null,
      undefined,
      true,
      123,
      'invalid',
      [],
    ]) {
      assert.deepEqual(
        sanitizeColumnVisibility(value),
        {}
      )
    }
  })

  test('Inherited properties are ignored', () => {
    const value = Object.create({
      industry: false,
    })

    assert.deepEqual(
      sanitizeColumnVisibility(value),
      {}
    )
  })

  test('Original preferences are not mutated', () => {
    const original = Object.freeze({
      industry: false,
      name: false,
    })

    assert.deepEqual(
      sanitizeColumnVisibility(original),
      { industry: false }
    )

    assert.equal(original.name, false)
  })

  test('Stored preferences survive JSON round trip', () => {
    const original = {
      industry: false,
      contactCount: false,
    }

    const restored = JSON.parse(
      JSON.stringify(original)
    )

    assert.deepEqual(
      sanitizeColumnVisibility(restored),
      original
    )
  })

  test('All column IDs are unique', () => {
    const ids = CLIENT_COLUMN_CONFIG.map(
      column => column.id
    )

    assert.equal(
      new Set(ids).size,
      ids.length
    )
  })

  test('All configured column widths are positive', () => {
    for (const column of CLIENT_COLUMN_CONFIG) {
      assert.ok(
        CLIENT_COLUMN_WIDTHS[column.id] > 0
      )
    }
  })

  test('Seven columns are customizable', () => {
    assert.equal(
      CLIENT_HIDEABLE_COLUMNS.length,
      7
    )
  })

  test('Preference storage key is versioned', () => {
    assert.equal(
      CLIENT_COLUMN_STORAGE_KEY,
      'social-medea-client-columns-v1'
    )
  })

  test('Default table renders all ten columns', () => {
    const html = renderTable()

    assert.equal(getHeaderCount(html), 10)
    assert.equal(
      getCellCount(html),
      data.items.length * 10
    )
  })

  test('Hidden column removes header and cells', () => {
    const html = renderTable({
      industry: false,
    })

    assert.equal(getHeaderCount(html), 9)
    assert.equal(
      getCellCount(html),
      data.items.length * 9
    )
    assert.doesNotMatch(html, />Industry<\/th>/)
  })

  test('Multiple hidden columns remain aligned', () => {
    const html = renderTable({
      industry: false,
      contactCount: false,
      activeServiceCount: false,
    })

    assert.equal(getHeaderCount(html), 7)
    assert.equal(
      getCellCount(html),
      data.items.length * 7
    )
  })

  test('Mandatory columns remain rendered', () => {
    const html = renderTable({
      name: false,
      selection: false,
      actions: false,
    })

    assert.equal(getHeaderCount(html), 10)
    assert.equal(
      getCellCount(html),
      data.items.length * 10
    )
  })

  test('All optional columns can be hidden', () => {
    const visibility = Object.fromEntries(
      CLIENT_HIDEABLE_COLUMNS.map(
        column => [column.id, false]
      )
    )

    const html = renderTable(visibility)

    assert.equal(getHeaderCount(html), 3)
    assert.equal(
      getCellCount(html),
      data.items.length * 3
    )
  })

  test('Reset restores all columns', () => {
    const html = renderTable(
      createDefaultColumnVisibility()
    )

    assert.equal(getHeaderCount(html), 10)
  })

  console.log(
    `\nAll ${passed} column visibility checks passed.`
  )
} finally {
  await server.close()
}
