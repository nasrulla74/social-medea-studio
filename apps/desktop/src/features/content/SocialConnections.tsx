import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Send, RefreshCw, Link2 } from 'lucide-react'
import type { CalendarEntry, ContentPost } from '@social-medea/shared-types'
import { useAuth } from '@/features/auth/context/auth-context'
import { request } from '@/features/ai/request'
import { clientService } from '@/features/clients/services'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/layout/PageHeader'
import { PageContainer } from '@/components/layout/PageContainer'

type Page = { name: string; platform: string; target: string }
type Account = Page & { brandId: string; id: string; expiresAt: string }
type Job = Page & {
  id: string
  brandId: string
  due: string
  caption: string
  attempts: number
  status: string
  message: string
  remoteId: string | null
}
type Result = { ready: boolean; enabled: boolean; accounts: Account[]; jobs: Job[]; more: boolean }
const field = 'max-w-full min-w-0 rounded border bg-background px-2 py-1.5'
function useMeta(workspace: string, page: number, enabled = true) {
  return useQuery({
    queryKey: ['meta', workspace, page],
    queryFn: () => request<Result>(workspace, 'POST', '/meta/list', { page }),
    enabled,
    refetchInterval: 20000,
    retry: false,
  })
}
const destination = (p: Page) => p.platform + ' · ' + p.name + ' (' + p.target + ')'
export function Publish({
  workspace,
  post,
  slot,
  done,
}: {
  workspace: string
  post: ContentPost
  slot?: CalendarEntry
  done?: () => void
}) {
  const platform = slot?.platform ?? post.platform
  const supported = ['Facebook', 'Instagram'].includes(platform) && post.status === 'approved'
  const { data, error } = useMeta(workspace, 0, supported)
  const cache = useQueryClient()
  const [busy, set] = useState(false),
    [message, notify] = useState('')
  if (!supported) return null
  const account = data?.accounts.find((a) => a.brandId === post.brandId && a.platform === platform)
  const when = slot?.startsAt
    ? new Date(slot.startsAt).toLocaleString(undefined, { timeZoneName: 'short' })
    : 'now'
  const title = slot ? 'Enable automatic publishing' : 'Publish now'
  async function publish() {
    if (
      !account ||
      !window.confirm(
        'Publish to ' +
          destination(account) +
          ' · ' +
          when +
          '?\n\n' +
          post.caption +
          '\n' +
          post.hashtags +
          '\n' +
          (post.asset?.name ?? 'Text only') +
          '\n\nThis authorizes a live post.',
      )
    )
      return
    set(true)
    notify('')
    try {
      await request(workspace, 'POST', '/meta/enqueue', {
        postId: post.id,
        postRevision: post.revision,
        accountId: account.id,
        slot: slot ? { id: slot.id, revision: slot.revision } : null,
        confirm: true,
      })
      notify('Queued. Check Social Connections for delivery status.')
      void cache.invalidateQueries({ queryKey: ['meta', workspace] })
      done?.()
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Check history before retrying.')
    } finally {
      set(false)
    }
  }
  return (
    <div className="space-y-2 rounded border p-2 text-xs">
      {error?.message ??
        (!account ? (
          'Connect ' + platform + ' in Social Connections.'
        ) : !data?.enabled ? (
          'Meta publishing is disabled on this API.'
        ) : (
          <>
            <p>
              {destination(account)} · {when}
            </p>
            <Button size="sm" disabled={busy} onClick={() => void publish()}>
              <Send />
              {title}
            </Button>
          </>
        ))}
      {message && <p role="status">{message}</p>}
    </div>
  )
}
export function SocialConnections() {
  const auth = useAuth()
  if (!auth || !['admin', 'owner'].includes(auth.workspace.role))
    return <p>Only owners and admins manage publishing.</p>
  return <Panel key={auth.workspace.id} workspace={auth.workspace.id} />
}
function Panel({ workspace }: { workspace: string }) {
  const cache = useQueryClient()
  const [page, turn] = useState(0)
  const { data, refetch, error, dataUpdatedAt } = useMeta(workspace, page)
  const directory = useQuery({
    queryKey: ['brand-studio', workspace],
    queryFn: () => clientService.brandDirectory(),
  })
  const brands = (directory.data ?? []).flatMap((c) =>
    c.brands.filter((b) => !b.archivedAt).map((b) => ({ id: b.id, name: c.name + ' · ' + b.name })),
  )
  const name = (id: string) => brands.find((b) => b.id === id)?.name ?? 'Archived brand'
  const [brandId, brand] = useState(''),
    [code, pair] = useState(''),
    [pages, show] = useState<Page[]>([]),
    [index, choose] = useState(0)
  const [busy, wait] = useState(false),
    [message, notify] = useState('')
  async function run(op: string, body: object, success: string, confirmation?: string) {
    if (busy || (confirmation && !window.confirm(confirmation))) return
    wait(true)
    notify('')
    try {
      const result = await request<Page[]>(workspace, 'POST', '/meta/' + op, body)
      if (op === 'pages') {
        show(result)
        choose(0)
      }
      if (['start', 'link'].includes(op)) {
        pair('')
        show([])
      }
      notify(success)
      void cache.invalidateQueries({ queryKey: ['meta', workspace] })
      void cache.invalidateQueries({ queryKey: ['calendar', workspace] })
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Operation failed.')
    } finally {
      wait(false)
    }
  }
  const selected = pages[index]
  return (
    <PageContainer>
      <PageHeader
        title="Social Connections"
        description="Facebook Pages and linked Instagram professional accounts"
        actions={
          <Button variant="outline" onClick={() => void refetch()}>
            <RefreshCw />
            Refresh
          </Button>
        }
      />
      <fieldset disabled={busy} className="space-y-4 text-xs min-w-0">
        {data && !data.ready && (
          <p className="rounded border p-3">Configure Meta credentials on the API before connecting.</p>
        )}
        {data?.ready && (
          <section className="space-y-3 rounded-lg border p-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Connect a destination</h2>
              <span>Live publishing {data.enabled ? 'enabled' : 'disabled'}</span>
            </div>
            <p className="text-muted-foreground">
              Sign in with Facebook, then paste the private pairing code here within ten minutes. Connect
              one destination per login.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void run('start', {}, 'Complete sign-in in your browser.')}>
                <Link2 />
                Connect Facebook
              </Button>
              <input
                type="password"
                autoComplete="off"
                placeholder="Pairing code"
                className={field}
                value={code}
                onChange={(e) => {
                  pair(e.target.value.trim())
                  show([])
                }}
              />
              <Button
                variant="outline"
                disabled={code.length !== 24}
                onClick={() => void run('pages', { code }, 'Select a destination and brand.')}
              >
                Find accounts
              </Button>
            </div>
            {selected && (
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Destination"
                  className={field}
                  value={index}
                  onChange={(e) => choose(Number(e.target.value))}
                >
                  {pages.map((p, i) => (
                    <option key={i} value={i}>
                      {destination(p)}
                    </option>
                  ))}
                </select>
                <select
                  className={field}
                  aria-label="Brand"
                  value={brandId}
                  onChange={(e) => brand(e.target.value)}
                >
                  <option value="">Choose brand</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <Button
                  disabled={!brandId}
                  onClick={() =>
                    void run(
                      'link',
                      { code, brandId, platform: selected.platform, target: selected.target },
                      'Account linked.',
                      'Link ' + destination(selected) + ' to ' + name(brandId) + '?',
                    )
                  }
                >
                  Link account
                </Button>
              </div>
            )}
          </section>
        )}
        {(error || directory.error || message || busy) && (
          <p className="rounded border p-2" role="status">
            {busy ? 'Working…' : (error?.message ?? directory.error?.message ?? message)}
          </p>
        )}
        <section className="overflow-auto rounded-lg border">
          <table className="w-full text-left">
            <thead className="bg-muted">
              <tr>
                {['Brand', 'Destination', 'Reconnect by', ''].map((h) => (
                  <th key={h} className="p-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data?.accounts.map((a) => (
                <tr key={a.id} className="border-t">
                  <td className="p-2">{name(a.brandId)}</td>
                  <td>{destination(a)}</td>
                  <td
                    className={
                      Date.parse(a.expiresAt) - dataUpdatedAt < 7 * 86400000 ? 'text-amber-600' : ''
                    }
                  >
                    {new Date(a.expiresAt).toLocaleString()}
                    {Date.parse(a.expiresAt) < dataUpdatedAt ? ' · Expired' : ''}
                  </td>
                  <td>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() =>
                        void run(
                          'disconnect',
                          { id: a.id },
                          'Disconnected locally.',
                          'Remove stored authorization for ' + destination(a) + '?',
                        )
                      }
                    >
                      Disconnect
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data?.accounts.length && <p className="p-3">No linked accounts.</p>}
        </section>
        <div className="flex items-center gap-2">
          <h2 className="mr-auto font-semibold">Delivery history</h2>
          <Button variant="ghost" size="xs" disabled={!page} onClick={() => turn(page - 1)}>
            Previous
          </Button>
          {page + 1}
          <Button variant="ghost" size="xs" disabled={!data?.more} onClick={() => turn(page + 1)}>
            Next
          </Button>
        </div>
        <div className="rounded-lg border divide-y">
          {!data?.jobs.length && (
            <p className="p-3">
              No deliveries. Open an approved post or scheduled occurrence to authorize publishing.
            </p>
          )}
          {data?.jobs.map((j) => (
            <div key={j.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <strong>
                  {name(j.brandId)} · {destination(j)}
                </strong>
                <p className="truncate">{j.caption}</p>
                <p className="text-muted-foreground">
                  {new Date(j.due).toLocaleString()} · Attempts {j.attempts}
                </p>
              </div>
              <div className="max-w-[40%]">
                <strong className="capitalize">{j.status}</strong>
                <p>{j.remoteId ?? j.message}</p>
              </div>
              {j.status === 'failed' && (
                <Button
                  disabled={!data.enabled}
                  size="xs"
                  onClick={() =>
                    void run(
                      'action',
                      { id: j.id, retry: true, attempts: j.attempts },
                      'Retry queued.',
                      'Retry live publishing to ' + destination(j) + ' now?',
                    )
                  }
                >
                  Retry
                </Button>
              )}
              {['pending', 'failed'].includes(j.status) && (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    void run(
                      'action',
                      { id: j.id, retry: false, attempts: j.attempts },
                      'Delivery cancelled. Calendar plan retained.',
                      'Cancel this delivery?',
                    )
                  }
                >
                  Cancel
                </Button>
              )}
            </div>
          ))}
        </div>
      </fieldset>
    </PageContainer>
  )
}
