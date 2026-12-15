const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { entry, filters, AnalyticsController } = require('./dist/analytics/analytics.controller')
const { aggregate, periods } = require('./dist/analytics/report')
const { WORKSPACE_PERMISSION_KEY } = require('./dist/common/context/workspace-permissions')
const { rate, roi } = require('@social-medea/shared-types')
const scope = { brandId: randomUUID(), platform: 'Facebook', campaignId: randomUUID() }
const metrics = {
  ...scope,
  day: '2028-02-29',
  impressions: 100,
  likes: 7,
  comments: 1,
  shares: 2,
  clicks: 4,
  conversions: 1,
  revenue: 20000,
}
const report = () =>
  aggregate({
    start: '2028-02-29',
    end: '2028-03-01',
    zone: 'Indian/Maldives',
    brands: [{ id: scope.brandId, name: 'Brand', clientId: 'client', client: { name: 'Client' } }],
    campaigns: [
      {
        id: scope.campaignId,
        brandId: scope.brandId,
        name: 'Campaign',
        start: '2028-02-01',
        end: '2028-03-01',
        budget: 40000,
        currency: 'MVR',
        actual: 2,
        target: 5,
        metric: 'Leads',
      },
    ],
    expenses: [
      { campaignId: scope.campaignId, amount: 10000, day: '2028-03-01' },
      { campaignId: scope.campaignId, amount: 2500, day: '2028-02-28' },
    ],
    posts: [
      { ...scope, status: 'approved', createdAt: new Date('2028-02-28T19:00Z') },
      { ...scope, status: 'draft', createdAt: new Date('2028-02-28T18:59Z') },
    ],
    deliveries: ['published', 'failed', 'unknown', 'cancelled', 'pending', 'sending'].map((status) => ({
      ...scope,
      status,
      due: new Date('2028-03-01T18:59Z'),
    })),
    metrics: [metrics, { ...metrics, campaignId: null, platform: 'X', revenue: null }],
  })
test('compares equal calendar periods across leap day and workspace midnight', () => {
  assert.deepEqual(periods('2028-02-29', '2028-03-01'), {
    previousStart: '2028-02-27',
    previousEnd: '2028-02-28',
    length: 2,
  })
  const r = report()
  assert.equal(r.previous.drafts, 1)
  assert.equal(r.current.approved, 1)
  assert.equal(r.daily[0].posts, 1)
  assert.equal(r.daily[1].published, 1)
  assert.equal(r.brands[0].engagements, 20)
  assert.equal(r.clients[0].impressions, 200)
  assert.equal(r.platforms.length, 2)
  assert.equal(r.campaigns[0].performance.engagements, 10)
})
test('excludes pending, cancelled and unknown deliveries from resolved rate', () => {
  const r = report().current
  assert.equal(r.pending, 2)
  assert.equal(rate(r.published, r.published + r.failed), 50)
  assert.equal(rate(0, 0), null)
})
test('separates lifetime from period expenses and unknown ROI from negative ROI', () => {
  const c = report().campaigns[0]
  assert.equal(c.lifetimeSpent, 12500)
  assert.equal(c.previousSpent, 2500)
  assert.equal(roi(c.previousRevenue, c.previousSpent), null)
  assert.equal(roi(c.revenue, c.spent), 100)
  assert.equal(roi(0, 100), -100)
  assert.equal(roi(100, 0), null)
})
test('manual entry enforces nonnegative counts, known platform and scoped revenue', () => {
  const v = { ...metrics, currency: 'MVR' }
  assert.ok(entry.safeParse(v).success)
  for (const patch of [
    { workspaceId: 'other' },
    { currency: null },
    { campaignId: null },
    { likes: -1 },
    { shares: 0.1 },
    { platform: 'invalid' },
    { revenue: 0.2 },
  ]) {
    assert.equal(entry.safeParse({ ...v, ...patch }).success, false)
  }
  assert.equal(filters.safeParse({ start: '2028-02-01', end: '2028-01-01' }).success, false)
  assert.equal(
    Reflect.getMetadata(WORKSPACE_PERMISSION_KEY, AnalyticsController.prototype.save),
    'write',
  )
})
