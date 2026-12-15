import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, RefreshCw, Plus } from 'lucide-react'
import {
  localMinute,
  shiftDay,
  type AnalyticsOptions,
  type AnalyticsReport,
  type DailyMetric,
} from '@social-medea/shared-types'
import { useAuth } from '@/features/auth/context/auth-context'
import { request } from '@/features/ai/request'
import { money } from '@/features/campaigns/money'
import { Button } from '@/components/ui/button'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { MetricForm } from './MetricForm'
import { Dashboard } from './Dashboard'
import { download } from './report'
const field = 'min-w-0 max-w-56 rounded-md border bg-background px-2 py-1.5'
export function Analytics() {
  const a = useAuth()
  return a ? (
    <Report
      key={a.workspace.id}
      workspace={a.workspace.id}
      timezone={a.workspace.timezone}
      write={['manager', 'admin', 'owner'].includes(a.workspace.role)}
    />
  ) : null
}
function Report({
  workspace,
  timezone,
  write,
}: {
  workspace: string
  timezone: string
  write: boolean
}) {
  const cache = useQueryClient()
  const [today] = useState(() => localMinute(new Date(), timezone).slice(0, 10))
  const [dates, setDates] = useState({ start: shiftDay(today, -29), end: today })
  const [clientId, client] = useState(''),
    [brandId, brand] = useState(''),
    [campaignId, campaign] = useState('')
  const [page, turn] = useState(0),
    [tab, view] = useState('Overview')
  const [editor, edit] = useState<DailyMetric | null | undefined>()
  const [notice, say] = useState('')
  const valid =
    !!dates.start &&
    !!dates.end &&
    dates.start >= '2000-01-01' &&
    dates.end < '2200-01-01' &&
    dates.end >= dates.start &&
    dates.end <= shiftDay(dates.start, 365)
  const range = {
    ...dates,
    clientId: clientId || undefined,
    brandId: brandId || undefined,
    campaignId: campaignId || undefined,
  }
  const api = <T,>(op: string, body: unknown) => request<T>(workspace, 'POST', '/analytics/' + op, body)
  const options = useQuery({
    queryKey: ['analytics', workspace, 'options'],
    queryFn: () => api<AnalyticsOptions>('options', {}),
    retry: false,
  })
  const report = useQuery({
    queryKey: ['analytics', workspace, 'report', range],
    queryFn: () => api<AnalyticsReport>('report', range),
    enabled: valid,
    retry: false,
  })
  const manual = tab === 'Daily metrics'
  const entries = useQuery({
    queryKey: ['analytics', workspace, 'entries', range, page],
    queryFn: () => api<{ items: DailyMetric[]; more: boolean }>('entries', { range, page }),
    enabled: manual && valid,
    retry: false,
  })
  const brands = options.data?.brands ?? [],
    campaigns = options.data?.campaigns ?? []
  const clients = new Map(brands.map((b) => [b.clientId, b.client]))
  const available = brands.filter((b) => !clientId || b.clientId === clientId)
  const names = new Map(brands.map((b) => [b.id, b.client + ' · ' + b.name]))
  const current = campaigns.find((c) => c.id === campaignId)
  const scope =
    [clients.get(clientId), names.get(brandId), current?.name].filter(Boolean).join(' / ') ||
    'All clients'
  const r = report.data
  const error = options.error ?? report.error ?? (manual ? entries.error : null)
  function refresh() {
    void cache.invalidateQueries({ queryKey: ['analytics', workspace] })
  }
  function reset() {
    turn(0)
    say('')
  }
  return (
    <PageContainer>
      <PageHeader
        title="Analytics"
        description="Content, publishing and campaign results"
        actions={
          <>
            <Button variant="outline" title="Refresh report" onClick={refresh}>
              <RefreshCw />
              Refresh
            </Button>
            <Button
              variant="outline"
              disabled={!r || !valid || !options.data}
              onClick={() => r && download(r, scope)}
            >
              <Download />
              Export CSV
            </Button>
            {write && (
              <Button disabled={!options.data || !valid} onClick={() => edit(null)}>
                <Plus />
                Add metrics
              </Button>
            )}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {[7, 30, 90].map((n) => (
          <Button
            variant="outline"
            size="xs"
            key={n}
            onClick={() => {
              reset()
              setDates({ start: shiftDay(today, 1 - n), end: today })
            }}
          >
            {n} days
          </Button>
        ))}
        <input
          aria-label="From date"
          type="date"
          className={field}
          value={dates.start}
          onChange={(e) => {
            reset()
            setDates({ ...dates, start: e.target.value })
          }}
        />
        –
        <input
          aria-label="To date"
          type="date"
          className={field}
          value={dates.end}
          onChange={(e) => {
            reset()
            setDates({ ...dates, end: e.target.value })
          }}
        />
        <select
          aria-label="Client filter"
          className={field}
          value={clientId}
          onChange={(e) => {
            reset()
            client(e.target.value)
            brand('')
            campaign('')
          }}
        >
          <option value="">All clients</option>
          {Array.from(clients).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Brand filter"
          className={field}
          value={brandId}
          onChange={(e) => {
            reset()
            brand(e.target.value)
            campaign('')
          }}
        >
          <option value="">All brands</option>
          {available.map((b) => (
            <option key={b.id} value={b.id}>
              {names.get(b.id)}
            </option>
          ))}
        </select>
        <select
          aria-label="Campaign filter"
          className={field}
          value={campaignId}
          onChange={(e) => {
            reset()
            campaign(e.target.value)
          }}
        >
          <option value="">All campaigns</option>
          {campaigns
            .filter(
              (c) => available.some((b) => b.id === c.brandId) && (!brandId || c.brandId === brandId),
            )
            .map((c) => (
              <option key={c.id} value={c.id}>
                {names.get(c.brandId)} · {c.name}
              </option>
            ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-1 border-b pb-2">
        {['Overview', 'Performance', 'Campaigns', 'Daily metrics'].map((t) => (
          <Button key={t} size="sm" variant={t === tab ? 'secondary' : 'ghost'} onClick={() => view(t)}>
            {t}
          </Button>
        ))}
        {r && (
          <span className="ml-auto text-xs text-muted-foreground">
            Compared with {r.previousStart} – {r.previousEnd} · {r.zone}
          </span>
        )}
      </div>
      <div className="space-y-4 text-xs tabular-nums">
        {notice && <p role="status">{notice}</p>}
        {!valid ? (
          <p role="alert">Select an ordered range of up to 366 days.</p>
        ) : error ? (
          <p role="alert" className="text-destructive">
            {error.message}
          </p>
        ) : !r || !options.data ? (
          <p>Loading report…</p>
        ) : manual ? (
          <>
            <p>
              Manual totals per day, brand, platform and campaign. Edit an existing entry to correct it.
            </p>
            <div className="overflow-auto rounded-lg border">
              <table className="w-full whitespace-nowrap text-right [&_td]:p-2 [&_th]:p-2">
                <thead className="bg-muted">
                  <tr>
                    {[
                      'Day',
                      'Brand / Campaign',
                      'Platform',
                      'Impressions',
                      'Likes',
                      'Comments',
                      'Shares',
                      'Clicks',
                      'Conversions',
                      'Revenue',
                      '',
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {entries.data?.items.map((m) => {
                    const c = campaigns.find((v) => v.id === m.campaignId)
                    const active = brands.some((b) => b.id === m.brandId && !b.archived) && !c?.archived
                    return (
                      <tr className="border-t" key={m.id}>
                        <td>{m.day}</td>
                        <td>
                          {names.get(m.brandId)}
                          <p className="text-muted-foreground">{c?.name ?? 'Outside campaigns'}</p>
                        </td>
                        <td>{m.platform}</td>
                        <td>{m.impressions}</td>
                        <td>{m.likes}</td>
                        <td>{m.comments}</td>
                        <td>{m.shares}</td>
                        <td>{m.clicks}</td>
                        <td>{m.conversions}</td>
                        <td>{m.revenue !== null && c ? money(m.revenue, c.currency) : '—'}</td>
                        <td>
                          {write && active && (
                            <Button size="xs" variant="outline" onClick={() => edit(m)}>
                              Edit
                            </Button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {!entries.data?.items.length && (
                <p className="p-4">
                  {entries.isPending ? 'Loading…' : 'No manual entries in this range.'}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" size="xs" disabled={!page} onClick={() => turn(page - 1)}>
                Previous
              </Button>
              {page + 1}
              <Button
                variant="outline"
                size="xs"
                disabled={!entries.data?.more}
                onClick={() => turn(page + 1)}
              >
                Next
              </Button>
            </div>
          </>
        ) : (
          <Dashboard r={r} tab={tab} />
        )}
      </div>
      {write && editor !== undefined && options.data && (
        <MetricForm
          workspace={workspace}
          options={options.data}
          initial={editor ?? undefined}
          brand={brands.find((b) => b.id === (current?.brandId || brandId) && !b.archived)?.id ?? ''}
          campaign={current?.archived ? '' : campaignId}
          day={dates.end}
          close={() => edit(undefined)}
          saved={(day, b, c) => {
            edit(undefined)
            say('Daily metrics saved.')
            view('Daily metrics')
            turn(0)
            client('')
            brand(b)
            campaign(c)
            if (day < dates.start || day > dates.end) setDates({ start: day, end: day })
            refresh()
          }}
        />
      )}
    </PageContainer>
  )
}
