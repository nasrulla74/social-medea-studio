import { useEffect, useState, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  localMinute,
  postLimits,
  queueState,
  type ContentPost,
  type CalendarEntry,
} from '@social-medea/shared-types'
import { Button } from '@/components/ui/button'
import { request } from '@/features/ai/request'
import { dates, step, views, type View } from './calendar'
import { SlotDialog } from './SlotDialog'

const field = 'min-w-0 max-w-48 rounded-md border bg-background px-2 py-1.5'
const platforms = Object.keys(postLimits)
const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] }
const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const zones = Array.from(new Set(['UTC', deviceZone, ...(intl.supportedValuesOf?.('timeZone') ?? [])]))
const minute = (iso: string, zone: string) => localMinute(new Date(iso), zone)
type Props = {
  campaignId?: string
  workspace: string
  admin: boolean
  locked: boolean
  brands: { id: string; label: string }[]
  opened: ContentPost | null
  select: (post: ContentPost) => void
}
export function Planner({ workspace, admin, locked, brands, opened, select, campaignId }: Props) {
  const cache = useQueryClient()
  const key = 'calendar-zone-' + workspace
  const [zone, setZone] = useState(() => {
    const saved = localStorage.getItem(key)
    return saved && zones.includes(saved) ? saved : deviceZone
  })
  const [now, tick] = useState(Date.now)
  const today = localMinute(new Date(now), zone).slice(0, 10)
  const [day, go] = useState(today),
    [view, mode] = useState<View>('Month')
  const [brandId, brand] = useState(''),
    [platform, filter] = useState(''),
    [state, status] = useState('')
  const [error, fail] = useState(''),
    [notice, notify] = useState('')
  const [selected, edit] = useState<{ post: ContentPost; entry?: CalendarEntry; day: string } | null>(
    null,
  )
  const dragged = useRef<CalendarEntry | null>(null)
  const [loading, load] = useState(false)
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])
  const days = dates(day, view)
  const first = days[0],
    last = days[days.length - 1]
  const input = {
    first,
    last,
    zone,
    campaignId: campaignId || undefined,
    brandId: brandId || undefined,
    platform: platform || undefined,
  }
  const query = useQuery({
    queryKey: ['calendar', workspace, input],
    queryFn: () => request<CalendarEntry[]>(workspace, 'POST', '/calendar/range', input),
    retry: false,
    refetchInterval: 60000,
  })
  const entries = (query.data ?? []).filter(
    (e) => view !== 'Queue' || (!!e.startsAt && (!state || queueState(e, now) === state)),
  )
  const label = (id: string) => brands.find((b) => b.id === id)?.label ?? 'Archived brand'
  async function inspect(e: CalendarEntry, drop?: string) {
    if (locked || loading) return
    load(true)
    fail('')
    notify('')
    try {
      const post = await request<ContentPost>(workspace, 'POST', '/calendar/post', { id: e.postId })
      if (drop && !admin) return
      edit({ post, entry: e, day: drop ?? e.day })
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Refresh the calendar.')
    } finally {
      load(false)
    }
  }
  function card(e: CalendarEntry, full = false) {
    const s = queueState(e, now)
    const color =
      s === 'Overdue' || s === 'Blocked' || s === 'failed' || s === 'unknown'
        ? 'border-red-500 bg-red-500/10'
        : s === 'Planned'
          ? 'border-muted-foreground bg-muted'
          : s === 'Awaiting approval'
            ? 'border-amber-500 bg-amber-500/10'
            : 'border-emerald-500 bg-emerald-500/10'
    const time = e.startsAt ? minute(e.startsAt, zone).slice(11) : 'Plan'
    return (
      <button
        key={e.id}
        title={label(e.brandId) + ' · ' + s + ' · ' + e.caption}
        disabled={locked || loading}
        draggable={admin && !locked}
        onDragStart={(ev) => {
          dragged.current = e
          ev.dataTransfer.setData('text/plain', e.id)
          ev.dataTransfer.effectAllowed = 'move'
        }}
        onDragEnd={() => {
          dragged.current = null
        }}
        onClick={() => void inspect(e)}
        className={
          'w-full min-w-0 rounded border-l-2 p-1.5 text-left hover:ring-1 hover:ring-primary ' +
          color +
          (full ? ' grid grid-cols-[140px_1fr_150px] items-center gap-3' : ' block')
        }
      >
        <span className="block truncate font-semibold">
          {time} · {e.platform}
        </span>
        <span className="block truncate">
          {label(e.brandId)} · {e.caption}
        </span>
        <span className="block truncate text-[11px]">
          {s}
          {full && e.deadline && e.status !== 'approved' && (
            <span className="block">{minute(e.deadline, zone).replace('T', ' ')}</span>
          )}
        </span>
      </button>
    )
  }
  return (
    <section className="space-y-3 rounded-lg border p-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-md bg-muted p-1">
          {views.map((v) => (
            <Button size="xs" key={v} variant={v === view ? 'default' : 'ghost'} onClick={() => mode(v)}>
              {v}
            </Button>
          ))}
        </div>
        <Button size="xs" variant="outline" onClick={() => go(today)}>
          Today
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Previous period"
          onClick={() => go(step(day, view, -1))}
        >
          <ChevronLeft />
        </Button>
        <input
          type="date"
          className={field}
          value={day}
          onChange={(e) => {
            if (e.target.value && e.target.validity.valid) go(e.target.value)
          }}
          min="2001-01-01"
          max="2198-12-31"
        />
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Next period"
          onClick={() => go(step(day, view, 1))}
        >
          <ChevronRight />
        </Button>
        <select
          aria-label="Calendar timezone"
          className={field + ' ml-auto'}
          value={zone}
          onChange={(e) => {
            setZone(e.target.value)
            localStorage.setItem(key, e.target.value)
          }}
        >
          {zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <strong>
          {view === 'Month'
            ? new Date(day + 'T00:00Z').toLocaleDateString('en', {
                month: 'long',
                year: 'numeric',
                timeZone: 'UTC',
              })
            : first === last
              ? day
              : first + ' – ' + last}
        </strong>
        <select
          aria-label="Calendar brand"
          className={field}
          value={brandId}
          onChange={(e) => brand(e.target.value)}
        >
          <option value="">All brands</option>
          {brands.map((b) => (
            <option value={b.id} key={b.id}>
              {b.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Calendar platform"
          className={field}
          value={platform}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All platforms</option>
          {platforms.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        {view === 'Queue' && (
          <select
            className={field}
            aria-label="Queue status"
            value={state}
            onChange={(e) => status(e.target.value)}
          >
            <option value="">All states</option>
            {[
              'Awaiting approval',
              'Overdue',
              'Queued',
              'Due',
              'Blocked',
              'pending',
              'sending',
              'published',
              'failed',
              'unknown',
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
        <span className="text-muted-foreground">
          {loading || query.isFetching ? 'Loading…' : entries.length + ' entries'}
        </span>
        {admin && opened && (
          <Button
            className="ml-auto"
            size="sm"
            disabled={locked}
            onClick={() => edit({ post: opened, day: opened.day ?? day })}
          >
            <CalendarClock />
            Schedule selected post
          </Button>
        )}
      </div>
      {admin && (
        <p className="text-muted-foreground">
          Select a planned post or drag it to a date to schedule. Drag a timed entry to move just that
          occurrence. Only approved posts enter the ready queue.
        </p>
      )}
      {(query.error || error) && (
        <p className="text-destructive" role="alert">
          {error || query.error?.message}
        </p>
      )}
      {notice && (
        <p role="status" className="text-emerald-600">
          {notice}
        </p>
      )}
      {view === 'Queue' || view === 'Day' ? (
        <div className="space-y-1 overflow-auto max-h-96">
          {!entries.length && !query.isFetching && (
            <p className="p-4 text-muted-foreground">No matching entries in this period.</p>
          )}
          {entries.map((e, i) => (
            <div key={e.id}>
              {entries[i - 1]?.day !== e.day && <h3 className="py-2 font-semibold">{e.day}</h3>}
              {card(e, true)}
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid min-w-[770px] grid-cols-7 gap-px overflow-hidden rounded-md border bg-border">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div className="bg-muted p-1 text-center font-semibold" key={d}>
                {d}
              </div>
            ))}
            {days.map((d) => {
              const group = entries.filter((e) => e.day === d)
              return (
                <div
                  key={d}
                  className={
                    'min-w-0 space-y-1 bg-background p-1 ' +
                    (view === 'Month' ? 'min-h-20' : 'min-h-56') +
                    (today === d ? ' ring-1 ring-inset ring-primary' : '')
                  }
                  onDragOver={(e) => {
                    if (dragged.current) e.preventDefault()
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    const item = dragged.current
                    dragged.current = null
                    if (item) void inspect(item, d)
                  }}
                >
                  <button
                    className={
                      'w-full rounded px-1 text-left hover:bg-muted ' +
                      (d === today
                        ? 'font-bold text-primary'
                        : d.slice(0, 7) !== day.slice(0, 7)
                          ? 'text-muted-foreground'
                          : '')
                    }
                    onClick={() => {
                      go(d)
                      mode('Day')
                    }}
                  >
                    {view === 'Month' ? d.slice(8) : d.slice(5)}
                    {d === today ? ' · Today' : ''}
                  </button>
                  {group.slice(0, view === 'Month' ? 2 : group.length).map((e) => card(e))}
                  {view === 'Month' && group.length > 2 && (
                    <button
                      onClick={() => {
                        go(d)
                        mode('Day')
                      }}
                    >
                      +{group.length - 2} more
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
      {selected && (
        <SlotDialog
          {...selected}
          admin={admin}
          workspace={workspace}
          zone={zone}
          label={label(selected.post.brandId)}
          close={() => edit(null)}
          openPost={() => {
            edit(null)
            select(selected.post)
            document.getElementById('post-editor')?.scrollIntoView({ block: 'start' })
          }}
          saved={(message, date) => {
            edit(null)
            notify(message)
            tick(Date.now())
            if (date) go(date)
            void cache.invalidateQueries({ queryKey: ['calendar', workspace] })
          }}
        />
      )}
    </section>
  )
}
