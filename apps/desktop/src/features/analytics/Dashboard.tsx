import { useState } from 'react'
import { type AnalyticsReport, type Breakdown, rate, roi } from '@social-medea/shared-types'
import { money } from '@/features/campaigns/money'
import { fmt, percent, engagement, successRate } from './report'
const metrics = {
  posts: 'Posts created',
  published: 'Published',
  failed: 'Failed',
  impressions: 'Impressions',
  engagements: 'Engagements',
  clicks: 'Clicks',
  conversions: 'Conversions',
} as const
type Metric = keyof typeof metrics
function Chart({ r }: { r: AnalyticsReport }) {
  const [metric, choose] = useState<Metric>('posts')
  const [focus, highlight] = useState<number | null>(null)
  const size = Math.ceil(r.daily.length / 31)
  const sum = (data: Breakdown[], start: number) =>
    data.slice(start, start + size).reduce((n, d) => n + d[metric], 0)
  const manual = !['posts', 'published', 'failed'].includes(metric)
  const recorded = (data: Breakdown[], n: number) =>
    !manual || data.slice(n, n + size).some((d) => d.entries)
  const groups = Array.from({ length: Math.ceil(r.daily.length / size) }, (_, i) => {
    const n = i * size
    const label = (rows: Breakdown[]) =>
      rows[n].label + (size > 1 ? ' – ' + rows[Math.min(n + size, rows.length) - 1].label : '')
    return {
      label: label(r.daily),
      prior: label(r.priorDays),
      value: sum(r.daily, n),
      hasCurrent: recorded(r.daily, n),
      hasPrior: recorded(r.priorDays, n),
      before: sum(r.priorDays, n),
    }
  })
  const max = Math.max(1, ...groups.flatMap((g) => [g.value, g.before]))
  const info = (g: (typeof groups)[number]) =>
    g.label +
    ' · ' +
    (g.hasCurrent ? fmt(g.value) : 'No entry') +
    '  /  ' +
    g.prior +
    ' · ' +
    (g.hasPrior ? fmt(g.before) : 'No entry')
  return (
    <section className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-3">
        <strong className="text-sm">Trend</strong>
        <select
          className="rounded border bg-background p-1"
          aria-label="Trend metric"
          value={metric}
          onChange={(e) => choose(e.target.value as Metric)}
        >
          {Object.entries(metrics).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <span className="ml-auto flex items-center gap-1">
          <span className="size-2 rounded-full bg-teal-600" />
          Selected
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2 rounded-full bg-slate-400" />
          Previous
        </span>
      </div>
      <div className="text-muted-foreground" aria-live="polite">
        {focus !== null && groups[focus]
          ? info(groups[focus])
          : 'Select a pair of bars to compare ' + (size === 1 ? 'days' : size + '-day groups') + '.'}
      </div>
      <div className="flex h-36 items-end gap-1 border-b bg-[linear-gradient(to_top,var(--border)_1px,transparent_1px)] bg-[length:100%_25%]">
        {groups.map((g, i) => (
          <button
            key={g.label}
            className={
              'flex h-full min-w-0 flex-1 items-end justify-center gap-px hover:bg-muted ' +
              (focus === i ? 'bg-muted' : '')
            }
            onClick={() => highlight(i)}
            onFocus={() => highlight(i)}
            onMouseEnter={() => highlight(i)}
            title={info(g)}
            aria-label={info(g)}
          >
            <span
              className="w-1/2 max-w-12 rounded-t-sm bg-teal-600"
              style={{ height: g.value ? Math.max(1, (g.value * 100) / max) + '%' : '0' }}
            />
            <span
              className="w-1/2 max-w-12 rounded-t-sm bg-slate-400"
              style={{ height: g.before ? Math.max(1, (g.before * 100) / max) + '%' : '0' }}
            />
          </button>
        ))}
      </div>
      <div className="flex justify-between text-muted-foreground">
        <span>{r.start}</span>
        <span>{r.end}</span>
      </div>
    </section>
  )
}
function Table({ items, title }: { items: Breakdown[]; title: string }) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      <div className="overflow-auto rounded-lg border">
        <table className="w-full whitespace-nowrap text-right [&_td]:p-2 [&_th]:p-2">
          <thead className="bg-muted">
            <tr>
              <th className="text-left">{title}</th>
              {[
                'Posts',
                'Approved',
                'Published',
                'Failed',
                'Success',
                'Impressions',
                'Engagements',
                'Eng. rate',
                'Clicks',
                'Conversions',
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((v) => (
              <tr key={v.id} className="border-t hover:bg-muted/40">
                <td className="text-left font-medium">{v.label}</td>
                <td>{fmt(v.posts)}</td>
                <td>{fmt(v.approved)}</td>
                <td>{fmt(v.published)}</td>
                <td>{fmt(v.failed)}</td>
                <td>{percent(successRate(v))}</td>
                <td>{v.entries ? fmt(v.impressions) : '—'}</td>
                <td>{v.entries ? fmt(v.engagements) : '—'}</td>
                <td>{percent(engagement(v))}</td>
                <td>{v.entries ? fmt(v.clicks) : '—'}</td>
                <td>{v.entries ? fmt(v.conversions) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!items.length && <p className="p-4 text-muted-foreground">No activity in this period.</p>}
      </div>
    </section>
  )
}
export function Dashboard({ r, tab }: { r: AnalyticsReport; tab: string }) {
  const now = r.current,
    prev = r.previous
  if (tab === 'Performance')
    return (
      <>
        <Table title="Clients" items={r.clients} />
        <Table title="Brands" items={r.brands} />
        <Table title="Platforms" items={r.platforms} />
      </>
    )
  if (tab === 'Campaigns')
    return (
      <>
        <p className="text-muted-foreground">
          Spend and attributed revenue use the selected dates. Budget use and manual targets cover the
          whole campaign. ROI is unavailable without recorded revenue and positive spend.
        </p>
        <div className="overflow-auto rounded-lg border">
          <table className="w-full whitespace-nowrap text-right [&_td]:p-3 [&_th]:p-3">
            <thead className="bg-muted">
              <tr>
                <th className="text-left">Campaign</th>
                {[
                  'Posts',
                  'Engagements',
                  'Budget used',
                  'Spend',
                  'Revenue',
                  'ROI',
                  'Previous ROI',
                  'Result / target',
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.campaigns.map((c) => (
                <tr key={c.id} className="border-t">
                  <td className="text-left">
                    <strong>{c.name}</strong>
                    <p className="text-muted-foreground">{c.brand}</p>
                  </td>
                  <td>{c.performance.posts}</td>
                  <td>{c.performance.entries ? fmt(c.performance.engagements) : '—'}</td>
                  <td className={c.lifetimeSpent > c.budget ? 'text-destructive' : ''}>
                    {percent(rate(c.lifetimeSpent, c.budget))}
                    <p>
                      {money(c.lifetimeSpent, c.currency)} / {money(c.budget, c.currency)}
                    </p>
                  </td>
                  <td>{money(c.spent, c.currency)}</td>
                  <td>{c.revenue === null ? '—' : money(c.revenue, c.currency)}</td>
                  <td>{percent(roi(c.revenue, c.spent))}</td>
                  <td>{percent(roi(c.previousRevenue, c.previousSpent))}</td>
                  <td>
                    {c.metric}
                    <p>
                      {fmt(c.actual)} / {fmt(c.target)}
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!r.campaigns.length && (
            <p className="p-4">No campaigns overlap or have activity in these periods.</p>
          )}
        </div>
      </>
    )
  return (
    <>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {(['posts', 'published', 'impressions', 'engagements'] as const).map((k) => {
          const manual = k === 'impressions' || k === 'engagements'
          return (
            <div className="space-y-1 rounded-lg border p-3" key={k}>
              <p className="text-muted-foreground">{metrics[k]}</p>
              <strong className="block text-xl">{manual && !now.entries ? '—' : fmt(now[k])}</strong>
              <span className="text-muted-foreground">
                Previous · {manual && !prev.entries ? '—' : fmt(prev[k])}
              </span>
            </div>
          )
        })}
      </div>
      <Chart r={r} />
      <div className="grid gap-3 lg:grid-cols-3">
        {[
          ['Production', ['Draft', now.drafts], ['In review', now.review], ['Approved', now.approved]],
          [
            'Delivery',
            ['Success', percent(successRate(now))],
            ['Failure', percent(rate(now.failed, now.published + now.failed))],
            ['Failed', now.failed],
            ['Pending or sending', now.pending],
            ['Unknown', now.unknown],
            ['Cancelled', now.cancelled],
          ],
          [
            'Manual engagement',
            ['Engagement rate', percent(engagement(now))],
            ['Likes', now.likes],
            ['Comments', now.comments],
            ['Shares', now.shares],
            ['Clicks', now.clicks],
            ['Conversions', now.conversions],
          ],
        ].map(([title, ...rows]) => (
          <section key={String(title)} className="space-y-2 rounded-lg border p-4">
            <strong>{title}</strong>
            {title === 'Manual engagement' && !now.entries ? (
              <p>No entries for this period.</p>
            ) : (
              rows.map(([key, v]) => (
                <div key={key} className="flex justify-between">
                  <span>{key}</span>
                  <b>{typeof v === 'number' ? fmt(v) : v}</b>
                </div>
              ))
            )}
          </section>
        ))}
      </div>
      <p className="text-muted-foreground">
        Production shows the current status of posts created during this period. Delivery outcomes use
        the scheduled date. Success and failure rates include only published and failed jobs. Engagement
        rate counts likes, comments and shares divided by impressions.
      </p>
    </>
  )
}
