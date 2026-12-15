export const engagementFields = [
  'impressions',
  'likes',
  'comments',
  'shares',
  'clicks',
  'conversions',
] as const
export type Engagement = Record<(typeof engagementFields)[number], number>
export type DailyMetric = Engagement & {
  id: string
  revision: number
  day: string
  brandId: string
  campaignId: string | null
  platform: string
  revenue: number | null
}
export interface Performance extends Engagement {
  entries: number
  engagements: number
  posts: number
  drafts: number
  review: number
  approved: number
  published: number
  failed: number
  unknown: number
  pending: number
  cancelled: number
}
export type Breakdown = Performance & { label: string; id: string }
export interface CampaignResult {
  id: string
  name: string
  brand: string
  currency: string
  budget: number
  spent: number
  previousSpent: number
  lifetimeSpent: number
  revenue: number | null
  previousRevenue: number | null
  actual: number
  target: number
  metric: string
  performance: Performance
}
export interface AnalyticsReport {
  zone: string
  start: string
  end: string
  previousStart: string
  previousEnd: string
  current: Performance
  previous: Performance
  daily: Breakdown[]
  priorDays: Breakdown[]
  brands: Breakdown[]
  clients: Breakdown[]
  platforms: Breakdown[]
  campaigns: CampaignResult[]
}
export interface AnalyticsOptions {
  brands: { id: string; name: string; clientId: string; client: string; archived: boolean }[]
  campaigns: { id: string; brandId: string; name: string; currency: string; archived: boolean }[]
}
export function rate(n: number, d: number) {
  return d > 0 ? (n * 100) / d : null
}
export function roi(revenue: number | null, spend: number) {
  return revenue === null ? null : rate(revenue - spend, spend)
}
