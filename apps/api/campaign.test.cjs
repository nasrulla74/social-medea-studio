const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { CampaignController, campaignInput } = require('./dist/content/campaign.controller')
const { workspaceStorage } = require('./dist/common/context/workspace-context')
const { WORKSPACE_PERMISSION_KEY } = require('./dist/common/context/workspace-permissions')
const workspaceId = randomUUID(),
  brandId = randomUUID(),
  id = randomUUID()
const user = { workspaceId, userId: randomUUID(), role: 'manager' }
const data = {
  brandId,
  name: 'Winter',
  objective: 'Bookings',
  audience: 'Travellers',
  brief: 'Ocean',
  platforms: ['Instagram'],
  start: '2027-01-01',
  end: '2027-01-31',
  status: 'Planning',
  budget: 12345,
  currency: 'MVR',
  metric: 'Leads',
  target: 30,
  actual: 0,
}
test('checks date ranges, platform choices and integer money', () => {
  assert.ok(campaignInput.safeParse(data).success)
  for (const edit of [
    { workspaceId },
    { budget: 1.5 },
    { budget: -1 },
    { target: -1 },
    { end: '2026-12-31' },
    { end: '2027-02-30' },
    { platforms: [] },
    { platforms: ['X', 'X'] },
    { status: 'Deleted' },
    { platforms: ['other'] },
    { name: '  ' },
  ]) {
    assert.equal(campaignInput.safeParse({ ...data, ...edit }).success, false)
  }
})
test('guards campaign mutations by role', () => {
  for (const [action, role] of Object.entries({
    list: 'read',
    detail: 'read',
    save: 'write',
    archive: 'admin',
    candidates: 'write',
    change: 'write',
  }))
    assert.equal(
      Reflect.getMetadata(WORKSPACE_PERMISSION_KEY, CampaignController.prototype[action]),
      role,
    )
})
test('links unassigned posts only within the same brand without changing approval', async () => {
  const postId = randomUUID()
  const tx = {
    campaign: {
      updateManyAndReturn: async (q) => {
        assert.deepEqual(q.where, { workspaceId, id, revision: 2, archived: false })
        return [{ brandId }]
      },
    },
    contentPost: {
      updateMany: async (q) => {
        assert.deepEqual(q.where, { id: postId, workspaceId, brandId, campaignId: null })
        assert.deepEqual(q.data, { campaignId: id })
        return { count: 1 }
      },
    },
  }
  const api = new CampaignController({ $transaction: (fn) => fn(tx) })
  await workspaceStorage.run(user, () =>
    api.change({ id, revision: 2, action: { type: 'link', postId, attach: true } }),
  )
})
test('stale or archived campaign prevents expense writes', async () => {
  const api = new CampaignController({
    $transaction: (fn) => fn({ campaign: { updateManyAndReturn: async () => [] } }),
  })
  await workspaceStorage.run(user, () =>
    assert.rejects(
      api.change({
        id,
        revision: 1,
        action: { type: 'expense', day: '2027-01-03', amount: 123, label: 'Ad' },
      }),
      /changed/,
    ),
  )
})
