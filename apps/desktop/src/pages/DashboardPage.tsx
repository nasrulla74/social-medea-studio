import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Users, CalendarDays, Clock3, TriangleAlert, RefreshCw, ArrowUpRight } from 'lucide-react'
import { localMinute, shiftDay } from '@social-medea/shared-types'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { StatCard } from '@/components/dashboard/StatCard'
import { Button } from '@/components/ui/button'
import type { NavigationId } from '@/config/navigation'
import { useAuth } from '@/features/auth/context/auth-context'
import { request } from '@/features/ai/request'
import { money } from '@/features/campaigns/money'
type Navigate = (page: NavigationId) => void
type Report = {
  today: string
  clients: number
  pending: number
  scheduled: number
  failed: number
  published: number
  alerts: { name: string; platform: string; status: string; due: string }[]
  activity: { at: string; label: string }[]
  slots: { at: string; name: string; status: string }[]
  campaigns: {
    name: string
    metric: string
    actual: number
    target: number
    currency: string
    spend: number
  }[]
  business: null | {
    subscriptions: number
    renewals: { day: string; name: string }[]
    balances: { currency: string; open: number; issued: number; paid: number }[]
    usage: { name: string; count: number }[]
  }
}
const field = 'rounded-md border bg-background px-2 py-1 text-xs'
export function DashboardPage({ navigate }: { navigate: Navigate }) {
  const auth = useAuth()
  if (!auth) return null
  const w = auth.workspace
  return (
    <Overview key={w.id + w.role} workspace={w.id} role={w.role} zone={w.timezone} navigate={navigate} />
  )
}
function Panel({ title, go, children }: { title: string; go: () => void; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-md border bg-card p-3 text-xs">
      <button
        onClick={go}
        className="mb-2 flex w-full items-center justify-between font-semibold hover:underline"
      >
        {title}
        <ArrowUpRight size={14} />
      </button>
      {children}
    </section>
  )
}
function Row({ left, right }: { left: string; right: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t py-2">
      <span className="truncate" title={left}>
        {left}
      </span>
      <span className="shrink-0 text-muted-foreground tabular-nums">{right}</span>
    </div>
  )
}
function Overview({
  workspace,
  zone,
  role,
  navigate,
}: {
  workspace: string
  zone: string
  role: string
  navigate: Navigate
}) {
  const stamp = (value: string) => localMinute(new Date(value), zone).replace('T', ' ')
  const today = localMinute(new Date(), zone).slice(0, 10)
  const [days, setDays] = useState(30)
  const [custom, setCustom] = useState({ start: shiftDay(today, -29), end: today })
  const [rates, setRates] = useState<Record<string, string>>({})
  const { start, end } = days ? { start: shiftDay(today, 1 - days), end: today } : custom
  const valid =
    !!start &&
    !!end &&
    start >= '2000-01-01' &&
    end < '2200-01-01' &&
    start <= end &&
    end <= shiftDay(start, 365)
  const q = useQuery({
    queryKey: ['overview', workspace, role, zone, start, end],
    queryFn: () => request<Report>(workspace, 'POST', '/dashboard', { start, end }),
    enabled: valid,
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
  })
  const d = q.data,
    b = d?.business
  return (
    <PageContainer>
      <PageHeader
        title="Dashboard"
        description={'Workspace time · ' + zone}
        actions={
          <>
            <select
              className={field}
              aria-label="Report period"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              {[7, 30, 90].map((n) => (
                <option key={n} value={n}>
                  Last {n} days
                </option>
              ))}
              <option value={0}>Custom dates</option>
            </select>
            <Button
              variant="outline"
              title="Refresh dashboard"
              disabled={!valid || q.isFetching}
              onClick={() => void q.refetch()}
            >
              <RefreshCw />
            </Button>
          </>
        }
      />
      {!days && (
        <div className="flex gap-2">
          {(['start', 'end'] as const).map((k) => (
            <input
              key={k}
              type="date"
              aria-label={k}
              className={field}
              value={custom[k]}
              onChange={(e) => setCustom({ ...custom, [k]: e.target.value })}
            />
          ))}
        </div>
      )}
      {!valid ? (
        <p role="alert">Choose up to 366 consecutive days.</p>
      ) : q.error ? (
        <p role="alert" className="text-destructive">
          {q.error.message}
        </p>
      ) : !d ? (
        <p>Loading dashboard…</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <strong className="mr-auto">Today · {d.today}</strong>
            {['owner', 'admin', 'manager'].includes(role) && (
              <Button variant="outline" onClick={() => navigate('content-studio')}>
                Create content
              </Button>
            )}
            <Button variant="outline" onClick={() => navigate('clients')}>
              Clients
            </Button>
            {b && (
              <Button variant="outline" onClick={() => navigate('billing')}>
                Billing
              </Button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Active clients"
              value={d.clients}
              description={b ? b.subscriptions + ' active subscriptions' : 'Excludes archived clients'}
              icon={Users}
            />
            <StatCard
              title="Scheduled slots"
              value={d.scheduled}
              description="Remaining in the next 7 calendar days"
              icon={CalendarDays}
            />
            <StatCard
              title="Pending approval"
              value={d.pending}
              description="Posts awaiting review"
              icon={Clock3}
            />
            <StatCard
              title="Publishing alerts"
              value={d.failed}
              description="Failed or unknown delivery"
              icon={TriangleAlert}
            />
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Publishing calendar · next 7 days" go={() => navigate('content-calendar')}>
              {d.slots.map((s, n) => (
                <Row key={n} left={s.name} right={stamp(s.at).slice(5) + ' · ' + s.status} />
              ))}
              {!d.slots.length && 'No upcoming slots.'}
            </Panel>
            <Panel title="Publishing alerts" go={() => navigate('content-calendar')}>
              {d.alerts.map((a, n) => (
                <Row
                  key={n}
                  left={a.name + ' · ' + a.platform}
                  right={stamp(a.due).slice(0, 10) + ' · ' + a.status}
                />
              ))}
              {!d.failed && 'No failed or uncertain deliveries.'}
              {d.failed > 0 && (
                <p className="text-destructive">
                  Check the platform before retrying an uncertain delivery.
                </p>
              )}
            </Panel>
            {b && (
              <Panel title="Subscriptions due or upcoming · next 7 days" go={() => navigate('billing')}>
                {b.renewals.map((r, n) => (
                  <Row key={n} left={r.name} right={r.day + (r.day < d.today ? ' · overdue' : '')} />
                ))}
                {!b.renewals.length && 'No upcoming renewals.'}
              </Panel>
            )}
            {b && (
              <Panel title="Outstanding now · all invoices" go={() => navigate('billing')}>
                {b.balances.map((r) => (
                  <Row key={r.currency} left={r.currency} right={money(r.open, r.currency)} />
                ))}
                {!b.balances.length && 'No invoices.'}
              </Panel>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <strong>
              {start} – {end}
            </strong>
            <Button variant="outline" onClick={() => navigate('analytics')}>
              {d.published} published deliveries by scheduled date <ArrowUpRight />
            </Button>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {b && (
              <Panel title="Billing · issued and collected" go={() => navigate('billing')}>
                {b.balances.map((r) => (
                  <div key={r.currency}>
                    <Row left="Invoiced" right={money(r.issued, r.currency)} />
                    <Row left="Collected" right={money(r.paid, r.currency)} />
                  </div>
                ))}
                {!b.balances.length && 'No invoices.'}
              </Panel>
            )}
            <Panel title="Campaigns · current KPI and period spend" go={() => navigate('campaigns')}>
              {d.campaigns.map((c, n) => (
                <div key={n}>
                  <Row
                    left={c.name + ' · ' + c.metric}
                    right={c.actual + ' / ' + c.target + ' · ' + money(c.spend, c.currency)}
                  />
                  {c.target > 0 && (
                    <progress
                      className="mb-2 h-1 w-full"
                      aria-label={c.name}
                      value={c.actual}
                      max={c.target}
                    />
                  )}
                </div>
              ))}
              {!d.campaigns.length && 'No campaigns covering these dates.'}
            </Panel>
            <Panel title="Recent updates · posts and campaigns" go={() => navigate('content-studio')}>
              {d.activity.map((a, n) => (
                <Row key={n} left={a.label} right={stamp(a.at)} />
              ))}
              {!d.activity.length && 'No updates during this period.'}
            </Panel>
            {b && (
              <Panel title="AI usage · successful requests" go={() => navigate('ai-agents')}>
                {!b.usage.length ? (
                  'No recorded generations.'
                ) : (
                  <p className="mb-2 text-muted-foreground">
                    Enter your average USD cost per request for a session estimate. Provider invoices may
                    differ.
                  </p>
                )}
                {b.usage.map((u) => {
                  const price = rates[u.name] ?? ''
                  return (
                    <div key={u.name} className="flex flex-wrap items-center gap-2 border-t py-2">
                      <span className="mr-auto">
                        {u.name} × {u.count}
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        className={field + ' w-24'}
                        aria-label={'USD per request ' + u.name}
                        placeholder="USD / call"
                        value={price}
                        onChange={(e) => setRates({ ...rates, [u.name]: e.target.value })}
                      />
                      <span>
                        {price && Number(price) >= 0 && Number.isFinite(Number(price) * u.count)
                          ? '≈ $' + (Number(price) * u.count).toFixed(4)
                          : '—'}
                      </span>
                    </div>
                  )
                })}
              </Panel>
            )}
          </div>
        </>
      )}
    </PageContainer>
  )
}
