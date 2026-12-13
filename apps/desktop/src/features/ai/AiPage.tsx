import { useState, useEffect, useRef, useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, RefreshCw, Plug, X } from 'lucide-react'
import { IconButton } from '@/components/common/IconButton'
import { useAuth } from '@/features/auth/context/auth-context'
import { getWorkspaceRevision, isCurrentWorkspace } from '@/features/auth/context/active-workspace'
type Connection = { id: string; name: string; provider: string; model: string; active: boolean }
type Agent = {
  id: string
  name: string
  description: string
  connectionId: string
  model: string
  prompt: string
  active: boolean
}
type Draft = {
  id: string
  name: string
  provider: string
  model: string
  active: boolean
  apiKey: string
  description: string
  connectionId: string
  prompt: string
}
const blank: Draft = {
  id: '',
  name: '',
  provider: 'openai',
  model: '',
  active: true,
  apiKey: '',
  description: '',
  connectionId: '',
  prompt: '',
}
async function request<T>(
  workspaceId: string,
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  body?: unknown,
): Promise<T> {
  const revision = getWorkspaceRevision()
  if (!window.desktopBusiness) throw new Error('Desktop API unavailable.')
  const response = await window.desktopBusiness.request({
    workspaceId,
    method,
    path,
    ...(method === 'GET' ? {} : { body: body ?? {} }),
  })
  if (!isCurrentWorkspace(workspaceId, revision)) throw new Error('Workspace changed.')
  if (response.status === 401) window.dispatchEvent(new Event('auth:expired'))
  const result = response.body as {
    success?: boolean
    data?: T
    message?: string
    error?: { message?: string }
  } | null
  if (response.status >= 300 || !result?.success)
    throw new Error(result?.error?.message ?? result?.message ?? `Request failed (${response.status})`)
  return result.data as T
}
export function AiPage() {
  const auth = useAuth()
  if (!auth || !['owner', 'admin'].includes(auth.workspace.role))
    return <p>AI configuration requires a workspace administrator.</p>
  return <WorkspaceAi key={auth.workspace.id} workspaceId={auth.workspace.id} />
}
function WorkspaceAi({ workspaceId }: { workspaceId: string }) {
  const [keyRevision, bump] = useState(0)
  const qc = useQueryClient(),
    [tab, setTab] = useState<'connections' | 'agents'>('connections'),
    [draft, setDraft] = useState<Draft | null>(null),
    [search, setSearch] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('')
  const connections = useQuery({
    queryKey: ['ai-connections', workspaceId],
    queryFn: () => request<Connection[]>(workspaceId, 'GET', '/ai-connections'),
    retry: false,
  })
  const agents = useQuery({
    queryKey: ['ai-agents', workspaceId],
    queryFn: () => request<Agent[]>(workspaceId, 'GET', '/ai-agents'),
    retry: false,
  })
  const query = tab === 'connections' ? connections : agents
  const rows = (query.data ?? []).filter((row) => row.name.toLowerCase().includes(search.toLowerCase()))
  const field = (key: keyof Draft, value: string | boolean) =>
    setDraft((old) => (old ? { ...old, [key]: value } : null))
  const action = async (fn: () => Promise<void>) => {
    setBusy(true)
    setMessage('')
    try {
      await fn()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Request failed.')
    } finally {
      setBusy(false)
    }
  }
  const save = () => {
    if (!draft) return
    const d = draft
    void action(async () => {
      const body =
        tab === 'connections'
          ? {
              name: d.name,
              provider: d.provider,
              model: d.model,
              active: d.active,
              ...(d.apiKey ? { apiKey: d.apiKey } : {}),
            }
          : {
              name: d.name,
              description: d.description,
              connectionId: d.connectionId,
              model: d.model,
              prompt: d.prompt,
              active: d.active,
            }
      await request(workspaceId, d.id ? 'PATCH' : 'POST', `/ai-${tab}${d.id ? '/' + d.id : ''}`, body)
      await qc.invalidateQueries({ queryKey: [`ai-${tab}`, workspaceId] })
      if (tab === 'connections') await qc.invalidateQueries({ queryKey: ['workflows', workspaceId] })
      setDraft(null)
      setMessage('Saved successfully.')
    })
  }
  const input = 'w-full rounded border border-border bg-background px-2 py-1.5 text-sm'
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold">AI Agents</h1>
          <p className="text-muted-foreground">Manage AI connections and agent configurations.</p>
        </div>
      </div>
      <div className="flex items-center gap-2 border-b border-border pb-2">
        {(['connections', 'agents'] as const).map((t) => (
          <button
            key={t}
            disabled={busy}
            className={`rounded px-3 py-1.5 ${tab === t ? 'bg-muted font-semibold' : ''}`}
            onClick={() => {
              setTab(t)
              setDraft(null)
              setSearch('')
              setMessage('')
            }}
          >
            {t === 'connections' ? 'AI Connections' : 'Agents'}
          </button>
        ))}
        <div className="flex-1" />
        <input
          aria-label="Search"
          placeholder="Search by name"
          className={`${input} max-w-48`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <IconButton
          icon={RefreshCw}
          label="Refresh"
          disabled={busy}
          onClick={() => {
            void query.refetch()
          }}
        />
        <IconButton
          icon={Plus}
          label="Add record"
          disabled={busy}
          onClick={() => setDraft({ ...blank })}
        />
      </div>
      {message && (
        <p role="status" className="border border-border rounded p-2">
          {message}
        </p>
      )}
      <div className="flex gap-3 items-start">
        <div className="flex-1 min-w-0 overflow-x-auto border border-border rounded bg-background">
          <table className="w-full text-left">
            <thead className="bg-muted">
              <tr>
                {[
                  'Name',
                  tab === 'connections' ? 'Provider' : 'Connection',
                  'Model',
                  'Status',
                  'Actions',
                ].map((h) => (
                  <th key={h} className="p-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-border">
                  <td className="p-2">{row.name}</td>
                  <td className="p-2">
                    {'provider' in row
                      ? row.provider
                      : (connections.data?.find((c) => c.id === row.connectionId)?.name ?? 'Unknown')}
                  </td>
                  <td className="p-2">{row.model}</td>
                  <td className="p-2">{row.active ? 'Active' : 'Inactive'}</td>
                  <td className="flex p-1">
                    <IconButton
                      icon={Pencil}
                      label="Edit"
                      disabled={busy}
                      onClick={() => setDraft({ ...blank, ...row })}
                    />
                    {'provider' in row && (
                      <IconButton
                        icon={Plug}
                        label="Test connection"
                        disabled={busy || !row.active}
                        onClick={() => {
                          if (
                            !window.confirm(
                              `Test ${row.name} with saved model ${row.model}? This sends a small sample image to ${row.provider} and may incur a usage charge.`,
                            )
                          )
                            return
                          void action(async () => {
                            setMessage(`Testing ${row.model}…`)
                            const r = await request<{ verified?: boolean; model: string }>(
                              workspaceId,
                              'POST',
                              `/ai-connections/${row.id}/test`,
                              { model: row.model },
                            )
                            setMessage(
                              r.verified
                                ? `${row.name} · ${r.model} passed the image test.`
                                : 'Update the API to verify image support.',
                            )
                          })
                        }}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {query.isPending ? (
            <p className="p-4">Loading…</p>
          ) : query.isError ? (
            <p className="p-4">{query.error.message}</p>
          ) : !rows.length ? (
            <p className="p-4 text-muted-foreground">No records found.</p>
          ) : null}
        </div>
        {draft && (
          <form
            className="w-80 shrink-0 rounded border border-border bg-background p-3 flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              save()
            }}
          >
            <div className="flex items-center justify-between font-semibold">
              {draft.id ? 'Edit' : 'New'} {tab === 'connections' ? 'connection' : 'agent'}
              <IconButton icon={X} label="Close" disabled={busy} onClick={() => setDraft(null)} />
            </div>
            <fieldset disabled={busy} className="flex flex-col gap-3">
              <label>
                Name
                <input
                  required
                  maxLength={120}
                  className={input}
                  value={draft.name}
                  onChange={(e) => field('name', e.target.value)}
                />
              </label>
              {tab === 'connections' ? (
                <>
                  <label>
                    Provider
                    <select
                      className={input}
                      disabled={!!draft.id}
                      value={draft.provider}
                      onChange={(e) =>
                        setDraft({ ...draft, provider: e.target.value, apiKey: '', model: '' })
                      }
                    >
                      {['openai', 'anthropic', 'google', 'openrouter'].map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    API key {draft.id ? '(leave blank to keep existing)' : ''}
                    <input
                      type="password"
                      autoComplete="new-password"
                      required={!draft.id}
                      className={input}
                      value={draft.apiKey}
                      onChange={(e) => {
                        bump((n) => n + 1)
                        field('apiKey', e.target.value)
                      }}
                    />
                  </label>
                </>
              ) : (
                <>
                  <label>
                    Connection
                    <select
                      required
                      className={input}
                      value={draft.connectionId}
                      onChange={(e) => {
                        const c = connections.data?.find((x) => x.id === e.target.value)
                        setDraft((old) =>
                          old ? { ...old, connectionId: e.target.value, model: c?.model ?? '' } : null,
                        )
                      }}
                    >
                      <option value="">Select connection</option>
                      {connections.data?.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Description
                    <textarea
                      className={input}
                      maxLength={1000}
                      value={draft.description}
                      onChange={(e) => field('description', e.target.value)}
                    />
                  </label>
                  <label>
                    System prompt
                    <textarea
                      required
                      rows={8}
                      maxLength={30000}
                      className={input}
                      value={draft.prompt}
                      onChange={(e) => field('prompt', e.target.value)}
                    />
                  </label>
                </>
              )}
              <ModelPicker
                key={JSON.stringify([tab, draft.id, draft.connectionId, draft.provider, keyRevision])}
                workspaceId={workspaceId}
                savedId={tab === 'connections' ? draft.id : draft.connectionId}
                provider={draft.provider}
                apiKey={draft.apiKey}
                value={draft.model}
                change={(v) => field('model', v)}
                input={input}
              />
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={draft.active}
                  onChange={(e) => field('active', e.target.checked)}
                />
                Active
              </label>
              <button type="submit" className="rounded bg-primary text-primary-foreground p-2">
                {busy ? 'Saving…' : 'Save'}
              </button>
            </fieldset>
          </form>
        )}
      </div>
    </div>
  )
}

function ModelPicker({
  workspaceId,
  savedId,
  provider,
  apiKey,
  value,
  change,
  input,
}: {
  workspaceId: string
  savedId: string
  provider: string
  apiKey: string
  value: string
  change: (v: string) => void
  input: string
}) {
  const [models, setModels] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')
  const sequence = useRef(0)
  const load = useCallback(async () => {
    const ticket = ++sequence.current
    setLoading(true)
    setError('')
    try {
      const rows = await request<string[]>(
        workspaceId,
        'POST',
        '/ai-connections/models',
        apiKey ? { provider, apiKey } : { id: savedId },
      )
      if (ticket !== sequence.current) return
      setModels(rows)
      setFilter('')
      if (!rows.length) setError('The provider returned no models for this key.')
    } catch (e) {
      if (ticket === sequence.current) setError(e instanceof Error ? e.message : 'Model lookup failed.')
    } finally {
      if (ticket === sequence.current) setLoading(false)
    }
  }, [savedId, apiKey, workspaceId, provider])
  useEffect(() => {
    if (!savedId || apiKey) return
    const timer = setTimeout(() => void load(), 0)
    return () => {
      clearTimeout(timer)
    }
  }, [savedId, apiKey, load])
  const shown = models.filter(
    (m) => m === value || m.toLowerCase().includes(filter.trim().toLowerCase()),
  )
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span>Available models {models.length || ''}</span>
        <button
          type="button"
          className="rounded border px-2 py-1 disabled:opacity-50"
          disabled={loading || (!savedId && !apiKey.trim())}
          onClick={() => void load()}
        >
          {loading ? 'Loading…' : models.length ? 'Refresh models' : 'Load models'}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!!models.length && (
        <>
          <input
            type="search"
            aria-label="Filter models"
            placeholder="Filter models"
            className={input}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <select
            aria-label="Available models"
            className={input}
            value={models.includes(value) ? value : ''}
            onChange={(e) => change(e.target.value)}
          >
            <option value="" disabled>
              {shown.length ? 'Select a model' : 'No matches'}
            </option>
            {shown.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
          {value && !models.includes(value) && (
            <p className="text-muted-foreground">
              Current ID is absent from the list. Check spelling and access.
            </p>
          )}
        </>
      )}
      <label>
        Model ID
        <input
          required
          maxLength={200}
          className={input}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        For receipts, choose a model that accepts images and returns text. Save and test the connection.
      </p>
    </div>
  )
}
