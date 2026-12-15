import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw, Archive, Copy, Pencil, ArchiveRestore } from 'lucide-react'
import {
  campaignStates,
  postLimits,
  type CampaignDetail,
  type CampaignRow,
  type CampaignPost,
  type ContentPost,
} from '@social-medea/shared-types'
import { useAuth } from '@/features/auth/context/auth-context'
import { clientService } from '@/features/clients/services'
import { request } from '@/features/ai/request'
import { Composer } from '@/features/content/Composer'
import { Button } from '@/components/ui/button'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { CampaignForm } from './CampaignForm'
import { money, cents } from './money'
type Mode = 'detail' | 'create' | 'edit' | 'copy' | 'post'
const field = 'rounded-md bg-background border min-w-0 px-2 py-1.5'
const leave = () =>
  !document.querySelector('[data-unsaved-post="true"]') || window.confirm('Discard unsaved changes?')
export function Campaigns() {
  const a = useAuth()
  return a ? <Directory key={a.workspace.id} workspace={a.workspace.id} role={a.workspace.role} /> : null
}
function Directory({ workspace, role }: { workspace: string; role: string }) {
  const admin = ['owner', 'admin'].includes(role),
    write = admin || role === 'manager'
  const cache = useQueryClient()
  const [filters, set] = useState({
    brandId: '',
    status: '',
    platform: '',
    page: 0,
    search: '',
    archived: false,
  })
  const [id, choose] = useState(''),
    [mode, view] = useState<Mode>('detail')
  const [post, open] = useState<ContentPost | null>(null)
  const [busy, lock] = useState(false),
    [error, fail] = useState('')
  const [snapshot, freeze] = useState<CampaignDetail>()
  const directory = useQuery({
    queryKey: ['brand-studio', workspace],
    queryFn: () => clientService.brandDirectory(),
  })
  const brands = (directory.data ?? []).flatMap((c) =>
    c.brands.filter((b) => !b.archivedAt).map((b) => ({ ...b, label: c.name + ' · ' + b.name })),
  )
  const label = (key: string) => brands.find((b) => b.id === key)?.label ?? 'Archived brand'
  const api = <T,>(path: string, body: unknown) =>
    request<T>(workspace, 'POST', '/campaigns/' + path, body)
  const list = useQuery({
    queryKey: ['campaigns', workspace, filters],
    queryFn: () =>
      api<{ items: CampaignRow[]; more: boolean }>('list', {
        ...filters,
        status: filters.status || undefined,
        platform: filters.platform || undefined,
        brandId: filters.brandId || undefined,
      }),
    retry: false,
  })
  const detail = useQuery({
    queryKey: ['campaign', workspace, id],
    queryFn: () => api<CampaignDetail>('detail', { id }),
    enabled: !!id,
    retry: false,
  })
  const c = detail.data
  function change(f: Partial<typeof filters>) {
    set({ ...filters, page: 0, ...f })
  }
  function refresh() {
    for (const key of ['campaigns', 'campaign', 'campaign-options', 'content', 'calendar'])
      void cache.invalidateQueries({ queryKey: [key, workspace] })
  }
  function navigate(to: Mode, key = id) {
    if (busy || document.querySelector('[data-post-busy="true"]') || !leave()) return
    fail('')
    choose(key)
    view(to)
    freeze(c)
    open(null)
  }
  async function run(task: () => Promise<void>) {
    if (busy) return
    lock(true)
    fail('')
    try {
      await task()
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Operation failed.')
    } finally {
      lock(false)
    }
  }
  async function archive() {
    if (
      !c ||
      !window.confirm(
        (c.archived ? 'Restore ' : 'Archive ') +
          c.name +
          '? This does not change any scheduled publishing.',
      )
    )
      return
    await api('archive', { id, revision: c.revision, archived: !c.archived })
    refresh()
    choose('')
  }
  function openPost(postId?: string) {
    if (!postId) {
      navigate('post')
      return
    }
    void run(async () => {
      const result = await request<ContentPost>(workspace, 'POST', '/calendar/post', { id: postId })
      freeze(c)
      open(result)
      view('post')
    })
  }
  const failure = error || list.error?.message || directory.error?.message || detail.error?.message
  return (
    <PageContainer>
      <PageHeader
        title="Campaigns"
        description="Plan client campaigns, track spending and review linked content."
        actions={
          <>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                fail('')
                refresh()
                void directory.refetch()
              }}
            >
              <RefreshCw />
              Refresh
            </Button>
            {write && (
              <Button disabled={busy || mode === 'create'} onClick={() => navigate('create', '')}>
                <Plus />
                New campaign
              </Button>
            )}
          </>
        }
      />
      {failure && (
        <p role="alert" className="text-xs text-destructive">
          {failure}
        </p>
      )}
      <div className="grid items-start gap-4 text-xs xl:grid-cols-[minmax(360px,4fr)_minmax(430px,5fr)]">
        <section className="overflow-hidden rounded-lg border">
          <div className="grid grid-cols-2 gap-2 bg-muted/30 p-3">
            <input
              placeholder="Search campaigns"
              className={field}
              maxLength={100}
              value={filters.search}
              onChange={(e) => change({ search: e.target.value })}
            />
            <select
              aria-label="Filter brand"
              className={field}
              value={filters.brandId}
              onChange={(e) => change({ brandId: e.target.value })}
            >
              <option value="">All brands</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter status"
              className={field}
              value={filters.status}
              onChange={(e) => change({ status: e.target.value })}
            >
              <option value="">All statuses</option>
              {campaignStates.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Filter platform"
              className={field}
              value={filters.platform}
              onChange={(e) => change({ platform: e.target.value })}
            >
              <option value="">All platforms</option>
              {Object.keys(postLimits).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={filters.archived}
                onChange={(e) => change({ archived: e.target.checked })}
              />
              Archived only
            </label>
          </div>
          {!list.data?.items.length && (
            <p className="p-6 text-muted-foreground">
              {list.isPending ? 'Loading campaigns…' : 'No campaigns match this view.'}
            </p>
          )}
          {list.data?.items.map((row) => (
            <button
              key={row.id}
              disabled={busy}
              onClick={() => navigate('detail', row.id)}
              className={
                'flex w-full items-center gap-3 border-t p-3 text-left hover:bg-muted ' +
                (id === row.id ? 'bg-accent' : '')
              }
            >
              <span className="min-w-0 flex-1">
                <strong className="block truncate">{row.name}</strong>
                <span className="block truncate text-muted-foreground">{label(row.brandId)}</span>
                {row.start} – {row.end}
              </span>
              <span className="text-right">
                <span className="block">
                  {row.status} · {row._count.posts} posts
                </span>
                <span className={row.spent > row.budget ? 'text-destructive' : 'text-muted-foreground'}>
                  {money(row.spent, row.currency)} spent
                </span>
              </span>
            </button>
          ))}
          <div className="flex items-center justify-between border-t p-2">
            <Button
              variant="ghost"
              size="xs"
              disabled={!filters.page}
              onClick={() => change({ page: filters.page - 1 })}
            >
              Previous
            </Button>
            Page {filters.page + 1}
            <Button
              variant="ghost"
              size="xs"
              disabled={!list.data?.more}
              onClick={() => change({ page: filters.page + 1 })}
            >
              Next
            </Button>
          </div>
        </section>
        {mode === 'create' || mode === 'edit' || mode === 'copy' ? (
          <CampaignForm
            key={mode + id}
            workspace={workspace}
            brands={brands}
            source={mode === 'create' ? undefined : snapshot}
            duplicate={mode === 'copy'}
            cancel={() => navigate('detail')}
            saved={(key) => {
              choose(key)
              view('detail')
              refresh()
              if (mode !== 'edit')
                set({ brandId: '', status: '', platform: '', page: 0, search: '', archived: false })
            }}
          />
        ) : mode === 'post' && snapshot ? (
          <div className="space-y-3">
            <Button variant="outline" disabled={busy} onClick={() => navigate('detail')}>
              Back to {snapshot.name}
            </Button>
            <Composer
              workspace={workspace}
              admin={admin}
              write={write}
              brands={brands}
              initial={post}
              campaign={snapshot}
              defaultBrand={snapshot.brandId}
              lock={lock}
              saved={(p) => {
                open(p)
                refresh()
              }}
            />
          </div>
        ) : c ? (
          <section className="min-w-0 space-y-4 rounded-lg border p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="break-words text-base font-semibold">{c.name}</h2>
                <p>
                  {label(c.brandId)} · {c.archived ? 'Archived' : c.status}
                </p>
              </div>
              {write && !c.archived && (
                <Button
                  title="Edit campaign"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => navigate('edit')}
                >
                  <Pencil />
                </Button>
              )}
              {write && (
                <Button
                  title="Duplicate brief"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => navigate('copy')}
                >
                  <Copy />
                </Button>
              )}
              {admin && (
                <Button
                  title={c.archived ? 'Restore campaign' : 'Archive campaign'}
                  variant="outline"
                  size="icon-sm"
                  disabled={busy}
                  onClick={() => void run(archive)}
                >
                  {c.archived ? <ArchiveRestore /> : <Archive />}
                </Button>
              )}
            </div>
            <Details
              key={c.id}
              {...{ c, workspace, busy, openPost }}
              writable={write && !c.archived}
              change={(action, done) =>
                void run(async () => {
                  await api('change', { id: c.id, revision: c.revision, action })
                  refresh()
                  done?.()
                })
              }
            />
          </section>
        ) : (
          <p className="rounded-lg border p-8 text-center text-muted-foreground">
            {id ? 'Loading campaign…' : 'Select a campaign to see its brief, content and budget.'}
          </p>
        )}
      </div>
    </PageContainer>
  )
}
function Details({
  c,
  workspace,
  writable,
  busy,
  openPost,
  change,
}: {
  c: CampaignDetail
  workspace: string
  writable: boolean
  busy: boolean
  openPost: (id?: string) => void
  change: (action: object, done?: () => void) => void
}) {
  const [tab, select] = useState('Content'),
    [search, find] = useState(''),
    [page, turn] = useState(0),
    [error, fail] = useState('')
  const candidates = useQuery({
    queryKey: ['campaign-candidates', workspace, c.id, c.revision, search, page],
    queryFn: () =>
      request<{ items: CampaignPost[]; more: boolean }>(workspace, 'POST', '/campaigns/candidates', {
        id: c.id,
        search,
        page,
      }),
    enabled: tab === 'Link posts' && writable,
    retry: false,
  })
  const spent = c.expenses.reduce((sum, e) => sum + (e.voided ? 0 : e.amount), 0)
  const amount = (n: number) => money(n, c.currency)
  const linked = tab === 'Content'
  const posts = linked ? c.posts : candidates.data?.items
  const approved = c.posts.filter((p) => p.status === 'approved').length
  const slots = c.posts.reduce((n, p) => n + p._count.slots, 0)
  return (
    <>
      <div className="space-y-1 break-words">
        <p>
          {c.start} – {c.end} · {c.platforms.join(', ')}
        </p>
        <strong className="block">{c.objective}</strong>
        {c.audience && <p>Audience · {c.audience}</p>}
        <p className="max-h-36 overflow-auto whitespace-pre-wrap text-muted-foreground">{c.brief}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded border p-2">
          <p>Approved posts</p>
          <strong>
            {approved} / {c.posts.length}
          </strong>
          <p>{slots} calendar slots</p>
        </div>
        <div className="rounded border p-2">
          <p className="break-words">{c.metric} · manual</p>
          <strong>
            {c.actual} / {c.target}
          </strong>
          {c.target > 0 && <progress className="block w-full" max={c.target} value={c.actual} />}
        </div>
        <div className="rounded border p-2">
          <p>Budget · {amount(c.budget)}</p>
          <strong>{amount(spent)} spent</strong>
          <p className={spent > c.budget ? 'text-destructive' : ''}>
            {amount(Math.abs(c.budget - spent))} {spent > c.budget ? 'over' : 'left'}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1 border-b pb-2">
        {['Content', 'Spending', ...(writable ? ['Link posts'] : [])].map((t) => (
          <Button
            key={t}
            variant={t === tab ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => select(t)}
          >
            {t}
          </Button>
        ))}
        {writable && (
          <Button className="ml-auto" size="sm" disabled={busy} onClick={() => openPost()}>
            <Plus />
            New post
          </Button>
        )}
      </div>
      {tab === 'Spending' ? (
        <>
          {writable && (
            <form
              className="grid grid-cols-2 gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                fail('')
                const form = e.currentTarget,
                  data = new FormData(form)
                try {
                  const value = cents(String(data.get('amount')))
                  if (!value) throw Error('Enter a nonzero amount.')
                  change(
                    { type: 'expense', label: data.get('label'), day: data.get('day'), amount: value },
                    () => form.reset(),
                  )
                } catch (err) {
                  fail(err instanceof Error ? err.message : 'Invalid amount.')
                }
              }}
            >
              <input className={field} type="date" aria-label="Expense date" name="day" required />
              <input
                className={field}
                name="amount"
                inputMode="decimal"
                placeholder={'Amount in ' + c.currency}
                required
              />
              <input
                className={field}
                name="label"
                maxLength={160}
                placeholder="Expense description"
                required
              />
              <Button type="submit" disabled={busy}>
                Record expense
              </Button>
              {error && <p role="alert">{error}</p>}
            </form>
          )}
          {!c.expenses.length && <p>No expenses recorded.</p>}
          {c.expenses.map((e) => (
            <div key={e.id} className="flex items-center gap-2 border-b pb-2">
              <span className="min-w-0 flex-1 break-words">
                {e.day} · {e.label}
              </span>
              <span className={e.voided ? 'line-through' : ''}>{amount(e.amount)}</span>
              {e.voided
                ? 'Voided'
                : writable && (
                    <Button
                      variant="ghost"
                      size="xs"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm('Void ' + amount(e.amount) + ' for ' + e.label + '?'))
                          change({ type: 'void', expenseId: e.id })
                      }}
                    >
                      Void
                    </Button>
                  )}
            </div>
          ))}
        </>
      ) : (
        <>
          {!linked && (
            <div className="flex items-center gap-2">
              <input
                className={field + ' flex-1'}
                value={search}
                maxLength={100}
                placeholder="Search unassigned brand posts"
                onChange={(e) => {
                  find(e.target.value)
                  turn(0)
                }}
              />
              <Button size="xs" variant="outline" disabled={!page} onClick={() => turn(page - 1)}>
                Previous
              </Button>
              <Button
                size="xs"
                variant="outline"
                disabled={!candidates.data?.more}
                onClick={() => turn(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
          {!posts?.length && (
            <p className="text-muted-foreground">
              {linked
                ? 'Create a post from this brief or link an existing one.'
                : (candidates.error?.message ??
                  (candidates.isPending ? 'Loading…' : 'No unassigned posts found.'))}
            </p>
          )}
          {posts?.map((p) => (
            <div key={p.id} className="flex items-center gap-2 border-b pb-2">
              <div className="min-w-0 flex-1">
                <p className="truncate" title={p.caption}>
                  {p.caption}
                </p>
                <p className="text-muted-foreground">
                  {p.day ?? 'Undated'} · {p.platform} · {p.status} · {p._count.slots} slots
                </p>
                {((p.day && (p.day < c.start || p.day > c.end)) ||
                  !c.platforms.includes(p.platform)) && (
                  <span className="text-amber-600">Outside planned dates or platforms</span>
                )}
              </div>
              {linked && (
                <Button disabled={busy} size="xs" variant="outline" onClick={() => openPost(p.id)}>
                  Open
                </Button>
              )}
              {writable && (
                <Button
                  disabled={busy}
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    if (!linked || window.confirm('Unlink this post? Its schedule stays unchanged.'))
                      change({ type: 'link', postId: p.id, attach: !linked })
                  }}
                >
                  {linked ? 'Unlink' : 'Link'}
                </Button>
              )}
            </div>
          ))}
        </>
      )}
    </>
  )
}
