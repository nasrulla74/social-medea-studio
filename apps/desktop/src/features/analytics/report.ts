import { rate, roi, type AnalyticsReport, type Performance } from '@social-medea/shared-types'

export const fmt = (n: number) => n.toLocaleString('en')
export const percent = (n: number | null) => (n === null ? '—' : n.toFixed(1) + '%')
export const engagement = (r: Performance) => rate(r.engagements, r.impressions)
export const successRate = (r: Performance) => rate(r.published, r.published + r.failed)
export function csvCell(v: string | number | null) {
  if (v === null) return ''
  if (typeof v === 'number') return String(v)
  const text = /^[\s\p{Cc}]*[=+@-]/u.test(v) ? "'" + v : v
  return '"' + text.replace(/"/g, '""') + '"'
}
const counts = (r: Performance) => [
  r.posts,
  r.drafts,
  r.review,
  r.approved,
  r.published,
  r.failed,
  r.pending,
  r.unknown,
  r.cancelled,
  successRate(r),
  rate(r.failed, r.published + r.failed),
  r.entries,
  r.entries ? r.impressions : null,
  r.entries ? r.engagements : null,
  engagement(r),
  r.entries ? r.likes : null,
  r.entries ? r.comments : null,
  r.entries ? r.shares : null,
  r.entries ? r.clicks : null,
  r.entries ? r.conversions : null,
]
export function csv(report: AnalyticsReport, scope: string) {
  const r = report
  const rows = [
    ['Social Medea Studio', 'Analytics', scope, r.zone],
    ['Period', r.start, r.end],
    ['Prior period', r.previousStart, r.previousEnd],
    ['Delivery figures use scheduled date. Engagement is manual. Rates are percentages.'],
    [],
    [
      'Group',
      'Name',
      'Posts',
      'Draft',
      'In review',
      'Approved',
      'Published',
      'Failed',
      'Pending',
      'Unknown',
      'Cancelled',
      'Success %',
      'Failure %',
      'Manual entries',
      'Impressions',
      'Engagements',
      'Engagement %',
      'Likes',
      'Comments',
      'Shares',
      'Clicks',
      'Conversions',
    ],
    ['Total', 'Selected', ...counts(r.current)],
    ['Total', 'Previous', ...counts(r.previous)],
    ...(['clients', 'brands', 'platforms', 'daily', 'priorDays'] as const).flatMap((k) =>
      r[k].map((item) => [k, item.label, ...counts(item)]),
    ),
    ...r.campaigns.map((c) => ['Campaign', c.brand + ' · ' + c.name, ...counts(c.performance)]),
    [],
    [
      'Brand',
      'Campaign',
      'Currency',
      'Budget',
      'Lifetime spend',
      'Used %',
      'Period spend',
      'Period revenue',
      'ROI %',
      'Prior spend',
      'Prior revenue',
      'Prior ROI %',
      'Metric',
      'Current target',
      'Current actual',
    ],
    ...r.campaigns.map((c) => [
      c.brand,
      c.name,
      c.currency,
      c.budget / 100,
      c.lifetimeSpent / 100,
      rate(c.lifetimeSpent, c.budget),
      c.spent / 100,
      c.revenue === null ? null : c.revenue / 100,
      roi(c.revenue, c.spent),
      c.previousSpent / 100,
      c.previousRevenue === null ? null : c.previousRevenue / 100,
      roi(c.previousRevenue, c.previousSpent),
      c.metric,
      c.target,
      c.actual,
    ]),
  ]
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}
export function download(report: AnalyticsReport, scope: string) {
  const url = URL.createObjectURL(new Blob([csv(report, scope)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'analytics-' + report.start + '-' + report.end + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
