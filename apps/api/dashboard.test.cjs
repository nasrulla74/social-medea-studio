const { test } = require('node:test')
const assert = require('node:assert/strict')
const { boundary, range } = require('./dist/dashboard.controller')
test('dashboard uses half-open workspace days across DST and positive offsets', () => {
  assert.equal(boundary('2026-01-01', 'Indian/Maldives').toISOString(), '2025-12-31T19:00:00.000Z')
  assert.equal(
    boundary('2026-03-09', 'America/New_York') - boundary('2026-03-08', 'America/New_York'),
    23 * 3600000,
  )
})
test('dashboard rejects foreign scope, invalid or excessive windows', () => {
  const q = { start: '2024-01-01', end: '2024-12-31' }
  assert.ok(range.safeParse(q).success)
  for (const bad of [
    { workspaceId: 'other' },
    { end: '2025-01-01' },
    { start: '2024-02-30' },
    { end: '2023-12-31' },
  ])
    assert.ok(!range.safeParse({ ...q, ...bad }).success)
})
