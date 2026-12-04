import assert from 'node:assert/strict'
import { resolve } from 'node:path'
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
  passed += 1
  console.log(`PASS: ${name}`)
}

try {
  const { reconcileClientSelection } =
    await server.ssrLoadModule(
      '/src/features/clients/utils/client-selection.utils.ts'
    )

  const clients = [
    { id: 'client-001' },
    { id: 'client-002' },
    { id: 'client-003' },
  ]

  test('Empty selection remains empty', () => {
    assert.deepEqual(
      reconcileClientSelection({}, clients),
      {}
    )
  })

  test('Valid selected IDs are preserved', () => {
    const selection = {
      'client-001': true,
      'client-003': true,
    }

    assert.deepEqual(
      reconcileClientSelection(selection, clients),
      selection
    )
  })

  test('Removed client IDs are pruned', () => {
    assert.deepEqual(
      reconcileClientSelection(
        {
          'client-001': true,
          'client-999': true,
        },
        clients
      ),
      { 'client-001': true }
    )
  })

  test('Empty directory clears selection', () => {
    assert.deepEqual(
      reconcileClientSelection(
        { 'client-001': true },
        []
      ),
      {}
    )
  })

  test('Unchanged selection preserves object identity', () => {
    const selection = { 'client-001': true }

    assert.equal(
      reconcileClientSelection(selection, clients),
      selection
    )
  })

  test('Reordered records preserve selection', () => {
    const selection = { 'client-002': true }

    assert.equal(
      reconcileClientSelection(
        selection,
        [...clients].reverse()
      ),
      selection
    )
  })

  test('Original selection is not mutated', () => {
    const selection = Object.freeze({
      'client-001': true,
      'client-999': true,
    })

    reconcileClientSelection(selection, clients)

    assert.deepEqual(selection, {
      'client-001': true,
      'client-999': true,
    })
  })

  test('New records are not automatically selected', () => {
    assert.deepEqual(
      reconcileClientSelection(
        { 'client-001': true },
        [...clients, { id: 'client-004' }]
      ),
      { 'client-001': true }
    )
  })

  console.log(`\nAll ${passed} selection checks passed.`)
} finally {
  await server.close()
}
