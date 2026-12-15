const { test } = require('node:test')
const assert = require('node:assert/strict')
const { advance, billingInput, BillingController } = require('./dist/billing.controller')
const { WORKSPACE_PERMISSION_KEY } = require('./dist/common/context/workspace-permissions')
test('billing requires administrator privileges and rejects client supplied workspace and invalid amounts', () => {
  assert.equal(Reflect.getMetadata(WORKSPACE_PERMISSION_KEY, BillingController.prototype.run), 'admin')
  assert.equal(billingInput.safeParse({ op: 'list', workspaceId: 'wrong' }).success, false)
  const p = {
    op: 'pay',
    previous: 0,
    id: require('node:crypto').randomUUID(),
    receipt: 'test',
    day: '2024-02-29',
    amount: 1,
  }
  assert.ok(billingInput.safeParse(p).success)
  for (const amount of [-1, 0, 0.01, 2000000001])
    assert.equal(billingInput.safeParse({ ...p, amount }).success, false)
})
test('recurring periods clamp to month end without losing the original billing day', () => {
  const anchor = new Date('2024-01-31')
  const feb = advance(anchor, anchor, 'monthly')
  assert.equal(feb.toISOString().slice(0, 10), '2024-02-29')
  assert.equal(advance(feb, anchor, 'monthly').toISOString().slice(0, 10), '2024-03-31')
  assert.equal(advance(anchor, anchor, 'quarterly').toISOString().slice(0, 10), '2024-04-30')
  assert.equal(advance(feb, feb, 'annually').toISOString().slice(0, 10), '2025-02-28')
  assert.throws(() => advance(anchor, anchor, 'one_time'))
})
