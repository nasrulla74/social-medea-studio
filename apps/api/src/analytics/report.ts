import {
  engagementFields,
  shiftDay,
  type AnalyticsReport,
  type Performance,
  type Breakdown,
  type Engagement,
  type CampaignResult,
} from '@social-medea/shared-types'

export const empty = (): Performance => ({
  entries: 0,
  impressions: 0,
  likes: 0,
  comments: 0,
  shares: 0,
  clicks: 0,
  conversions: 0,
  engagements: 0,
  posts: 0,
  drafts: 0,
  review: 0,
  approved: 0,
  published: 0,
  failed: 0,
  unknown: 0,
  pending: 0,
  cancelled: 0,
})
type Scope = { brandId: string; platform: string; campaignId: string | null }
type Input = {
  start: string
  end: string
  zone: string
  brands: { id: string; name: string; clientId: string; client: { name: string } }[]
  campaigns: {
    id: string
    name: string
    brandId: string
    currency: string
    budget: number
    metric: string
    target: number
    actual: number
    start: string
    end: string
  }[]
  expenses: { campaignId: string; day: string; amount: number }[]
  posts: (Scope & { createdAt: Date; status: string })[]
  deliveries: (Scope & { due: Date; status: string })[]
  metrics: (Scope & Engagement & { day: string; revenue: number | null })[]
}
export function periods(start: string, end: string) {
  const length = 1 + (Date.parse(end) - Date.parse(start)) / 86400000
  return { length, previousStart: shiftDay(start, -length), previousEnd: shiftDay(start, -1) }
}
export function aggregate(data: Input): AnalyticsReport {
  const { start, end, zone } = data
  const { length, previousStart, previousEnd } = periods(start, end)
  const current = empty(),
    previous = empty()
  const brands = new Map(data.brands.map((b) => [b.id, b]))
  const group = (items: Map<string, Breakdown>, id: string, label: string) => {
    const existing = items.get(id)
    if (existing) return existing
    const row = { ...empty(), id, label }
    items.set(id, row)
    return row
  }
  const byBrand = new Map<string, Breakdown>(),
    byClient = new Map<string, Breakdown>(),
    byPlatform = new Map<string, Breakdown>()
  const days = new Map<string, Breakdown>()
  for (let i = 0; i < length * 2; i++) {
    const day = shiftDay(previousStart, i)
    group(days, day, day)
  }
  const campaigns = new Map<string, CampaignResult>()
  const relevant = new Set<string>()
  for (const c of data.campaigns) {
    const b = brands.get(c.brandId)
    if (!b) continue
    if (c.start <= end && c.end >= previousStart) relevant.add(c.id)
    campaigns.set(c.id, {
      id: c.id,
      name: c.name,
      brand: b.client.name + ' · ' + b.name,
      currency: c.currency,
      budget: c.budget,
      metric: c.metric,
      target: c.target,
      actual: c.actual,
      spent: 0,
      previousSpent: 0,
      lifetimeSpent: 0,
      revenue: null,
      previousRevenue: null,
      performance: empty(),
    })
  }
  for (const e of data.expenses) {
    const c = campaigns.get(e.campaignId)
    if (!c) continue
    c.lifetimeSpent += e.amount
    if (!days.has(e.day)) continue
    relevant.add(c.id)
    if (e.day >= start) c.spent += e.amount
    else c.previousSpent += e.amount
  }
  function add(item: Scope, day: string, apply: (row: Performance) => void) {
    const b = brands.get(item.brandId),
      daily = days.get(day)
    if (!daily || !b) return
    apply(daily)
    if (item.campaignId) relevant.add(item.campaignId)
    if (day < start) {
      apply(previous)
      return
    }
    apply(current)
    apply(group(byBrand, b.id, b.client.name + ' · ' + b.name))
    apply(group(byClient, b.clientId, b.client.name))
    apply(group(byPlatform, item.platform, item.platform))
    const c = item.campaignId && campaigns.get(item.campaignId)
    if (c) apply(c.performance)
  }
  const clock = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  for (const p of data.posts)
    add(p, clock.format(p.createdAt), (row) => {
      row.posts++
      if (p.status === 'approved') row.approved++
      else if (p.status === 'review') row.review++
      else row.drafts++
    })
  for (const d of data.deliveries)
    add(d, clock.format(d.due), (row) => {
      switch (d.status) {
        case 'published':
          row.published++
          break
        case 'failed':
          row.failed++
          break
        case 'cancelled':
          row.cancelled++
          break
        case 'unknown':
          row.unknown++
          break
        default:
          row.pending++
      }
    })
  for (const m of data.metrics) {
    add(m, m.day, (row) => {
      row.entries++
      for (const k of engagementFields) row[k] += m[k]
      row.engagements += m.likes + m.comments + m.shares
    })
    const c = m.campaignId && campaigns.get(m.campaignId)
    if (c && m.revenue !== null && days.has(m.day)) {
      const key = m.day >= start ? 'revenue' : 'previousRevenue'
      c[key] = (c[key] ?? 0) + m.revenue
    }
  }
  const sorted = (map: Map<string, Breakdown>) =>
    Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label))
  const all = Array.from(days.values())
  return {
    start,
    end,
    zone,
    previousStart,
    previousEnd,
    current,
    previous,
    daily: all.slice(length),
    priorDays: all.slice(0, length),
    brands: sorted(byBrand),
    clients: sorted(byClient),
    platforms: sorted(byPlatform),
    campaigns: Array.from(campaigns.values()).filter((c) => relevant.has(c.id)),
  }
}
