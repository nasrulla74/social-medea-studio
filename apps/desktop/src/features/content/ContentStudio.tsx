import { useState } from 'react'
import { Planner } from './Planner'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw, CalendarDays } from 'lucide-react'
import type { ContentPost, CampaignOption } from '@social-medea/shared-types'
import { useAuth } from '@/features/auth/context/auth-context'
import { request } from '@/features/ai/request'
import { clientService } from '@/features/clients/services'
import { Button } from '@/components/ui/button'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Composer } from './Composer'

export function ContentStudio({ agenda = false }: { agenda?: boolean }) {
  const auth = useAuth()
  return auth ? (
    <Studio
      workspace={auth.workspace.id}
      role={auth.workspace.role}
      agenda={agenda}
      key={auth.workspace.id + String(agenda)}
    />
  ) : null
}
const input = 'h-8 rounded-md border bg-background px-2 min-w-0'
function Studio({ workspace, role, agenda }: { workspace: string; role: string; agenda: boolean }) {
  const cache = useQueryClient()
  const admin = ['owner', 'admin'].includes(role),
    write = admin || role === 'manager'
  const [filters, set] = useState({ search: '', status: '', brandId: '', page: 0 })
  const [campaignId, campaign] = useState('')
  const campaigns = useQuery({
    queryKey: ['campaign-options', workspace],
    queryFn: () => request<CampaignOption[]>(workspace, 'POST', '/campaigns/options', {}),
    retry: false,
  })
  const [opened, open] = useState<ContentPost | null>(null)
  const [serial, bump] = useState(0)
  const [locked, lock] = useState(false)
  const directory = useQuery({
    queryKey: ['brand-studio', workspace],
    queryFn: () => clientService.brandDirectory(),
  })
  const brands = (directory.data ?? []).flatMap((c) =>
    c.brands.filter((b) => !b.archivedAt).map((b) => ({ ...b, label: c.name + ' · ' + b.name })),
  )
  const list = useQuery({
    queryKey: ['content', workspace, agenda, filters, campaignId],
    queryFn: () =>
      request<{ items: ContentPost[]; more: boolean }>(workspace, 'POST', '/content/list', {
        ...filters,
        campaignId: campaignId || undefined,
        agenda,
        brandId: filters.brandId || undefined,
        status: filters.status || undefined,
      }),
    retry: false,
  })
  function change(p: Partial<typeof filters>) {
    set({ ...filters, page: 0, ...p })
  }
  function select(p: ContentPost | null) {
    if (locked || (!p && !write)) return
    if (
      document.querySelector('[data-unsaved-post="true"]') &&
      !window.confirm('Discard unsaved content?')
    )
      return
    open(p)
    bump((s) => s + 1)
  }
  const items = list.data?.items ?? []
  return (
    <PageContainer>
      <PageHeader
        title={agenda ? 'Content Calendar' : 'AI Content Studio'}
        description={
          agenda
            ? 'Planning and opt-in Meta delivery · Review each occurrence'
            : 'Create brand posts, compare variations and review copy before approval.'
        }
        actions={
          <>
            <Button
              disabled={locked}
              variant="outline"
              title="Refresh posts and brands"
              onClick={() => {
                void list.refetch()
                if (agenda) void cache.invalidateQueries({ queryKey: ['calendar', workspace] })
                void directory.refetch()
                void campaigns.refetch()
              }}
            >
              <RefreshCw />
              Refresh
            </Button>
            {write && (
              <Button disabled={locked} onClick={() => select(null)}>
                <Plus />
                New post
              </Button>
            )}
          </>
        }
      />
      {(directory.error || list.error) && (
        <p role="alert" className="text-destructive">
          {(directory.error ?? list.error)?.message}
        </p>
      )}
      {Array.isArray(campaigns.data) && campaigns.data.length > 0 && (
        <label className="flex items-center gap-2 text-xs">
          Campaign
          <select
            className={input}
            value={campaignId}
            onChange={(e) => {
              campaign(e.target.value)
              change({ brandId: '' })
            }}
          >
            <option value="">All campaigns</option>
            {campaigns.data.map((c) => (
              <option key={c.id} value={c.id}>
                {brands.find((b) => b.id === c.brandId)?.label} · {c.name}
                {c.archived ? ' (archived)' : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {agenda && <Planner {...{ workspace, admin, brands, locked, select, opened, campaignId }} />}
      {agenda && <h2 className="text-sm font-semibold">Editorial agenda · Original planned dates</h2>}
      <div
        id="post-editor"
        className="grid items-start gap-4 text-xs lg:grid-cols-[minmax(300px,2fr)_minmax(390px,3fr)]"
      >
        <section className="rounded-lg border overflow-hidden">
          <div className="grid grid-cols-2 gap-2 p-3 bg-muted/30">
            <input
              className={input + ' col-span-2'}
              placeholder="Search captions"
              maxLength={100}
              value={filters.search}
              onChange={(e) => change({ search: e.target.value })}
            />
            <select
              aria-label="Filter by brand"
              className={input}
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
              aria-label="Filter by status"
              className={input}
              value={filters.status}
              onChange={(e) => change({ status: e.target.value })}
            >
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="review">In review</option>
              <option value="approved">Approved</option>
            </select>
          </div>
          {items.length === 0 && (
            <p className="p-5 text-muted-foreground">
              {list.isPending
                ? 'Loading…'
                : agenda
                  ? 'No dated posts match. Save a draft with a planned date.'
                  : 'No posts match. Start with a new post.'}
            </p>
          )}
          {items.map((p, i) => (
            <div key={p.id}>
              {agenda && items[i - 1]?.day !== p.day && (
                <h3 className="flex items-center gap-2 border-t bg-muted p-2 font-semibold">
                  <CalendarDays size={14} />
                  {p.day}
                </h3>
              )}
              <button
                disabled={locked}
                onClick={() => select(p)}
                className={
                  'flex w-full items-center gap-3 border-t p-3 text-left hover:bg-muted ' +
                  (opened?.id === p.id ? 'bg-accent' : '')
                }
              >
                {p.asset?.thumbnail && (
                  <img
                    className="size-11 rounded object-cover"
                    alt=""
                    src={'data:image/jpeg;base64,' + p.asset.thumbnail}
                  />
                )}
                <span className="min-w-0 flex-1">
                  <strong className="block truncate">{p.caption}</strong>
                  <span className="block truncate text-muted-foreground">
                    {brands.find((b) => b.id === p.brandId)?.label ?? 'Archived brand'} · {p.platform}
                  </span>
                </span>
                <span className="text-right">
                  <span
                    className={
                      'block capitalize ' +
                      (p.status === 'approved'
                        ? 'text-emerald-600'
                        : p.status === 'review'
                          ? 'text-amber-600'
                          : 'text-muted-foreground')
                    }
                  >
                    {p.status}
                  </span>
                  {!agenda && p.day}
                </span>
              </button>
            </div>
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
        {opened || write ? (
          <Composer
            key={serial}
            {...{ workspace, brands, admin, write, lock }}
            initial={opened}
            defaultBrand={filters.brandId}
            saved={(p) => {
              open(p)
              void list.refetch()
              if (agenda) void cache.invalidateQueries({ queryKey: ['calendar', workspace] })
            }}
          />
        ) : (
          <p>Select a post to view details.</p>
        )}
      </div>
    </PageContainer>
  )
}
