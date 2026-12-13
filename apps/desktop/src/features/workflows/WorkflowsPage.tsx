import {
  extractionId,
  accountingFormat,
  accountingPrompt,
  buchaaFormat,
} from '@social-medea/shared-types'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Archive, Copy, History, Play, Plus, RefreshCw, Settings2, Undo2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'
import { PageHeader } from '@/components/layout/PageHeader'
import { useAuth } from '@/features/auth/context/auth-context'
import type { Choice, WorkflowConfig, Workflow, Run, EntryKind } from '@social-medea/shared-types'
import {
  failure,
  field,
  kinds,
  pair,
  request,
  stack,
  useDirectory,
  useOptions,
  type Inventory,
} from './api'
import { Pick, Partner } from './Fields'
import { Runner } from './Runner'
export function WorkflowsPage() {
  const auth = useAuth()
  return auth && ['admin', 'owner'].includes(auth.workspace.role) ? (
    <Directory key={auth.workspace.id} workspace={auth.workspace.id} />
  ) : (
    <p>Workflows require owner or administrator access.</p>
  )
}
type Mode = 'Run' | 'Configuration' | 'History' | 'New' | 'Copy'
const modes = [
  ['Run', Play],
  ['Configuration', Settings2],
  ['History', History],
] as const
function Directory({ workspace }: { workspace: string }) {
  const query = useDirectory(workspace)
  const [panel, setPanel] = useState<{ mode: Mode; id: string }>()
  const [filter, setFilter] = useState({
    search: '',
    company: '',
    kind: '',
    category: '',
    archived: false,
  })
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const { data } = query
  if (!data) return <p>{query.error?.message || 'Loading workflows…'}</p>
  const { workflows, profiles } = data
  const current = workflows.find((w) => w.id === panel?.id)
  const companyKey = (w: Workflow) => w.config.connectionId + '/' + w.config.company
  const profileName = (w: Workflow) => profiles.find((p) => p.id === w.config.connectionId)?.name
  const companies = new Map(
    workflows.map((w) => [companyKey(w), w.companyName + ' · ' + profileName(w)]),
  )
  const rows = workflows
    .filter(
      (w) =>
        (!w.archived || filter.archived) &&
        (!filter.kind || filter.kind === w.config.kind) &&
        (!filter.company || filter.company === companyKey(w)) &&
        (!filter.category || filter.category === w.config.category) &&
        [w.config.name, w.journalName, w.accountName, w.partnerName, w.companyName, profileName(w)]
          .join(' ')
          .toLowerCase()
          .includes(filter.search.trim().toLowerCase()),
    )
    .sort((a, b) => a.config.name.localeCompare(b.config.name))
  function open(mode: Mode, id = '') {
    setError('')
    setPanel({ mode, id })
  }
  async function save(body: Record<string, unknown>) {
    setBusy(true)
    setError('')
    try {
      const result = await request<{ id?: string }>(workspace, body)
      await query.refetch()
      if (result.id) {
        setFilter({ search: '', kind: '', category: '', company: '', archived: false })
        open('Run', result.id)
      } else setPanel(undefined)
    } catch (e) {
      setError(failure(e))
    } finally {
      setBusy(false)
    }
  }
  const mode = panel?.mode
  return (
    <div className={stack}>
      <PageHeader
        title="Workflows"
        description="Review receipt details and post invoices, bills and payments to Odoo."
      />
      <fieldset disabled={busy} className="flex flex-wrap items-center gap-2">
        <input
          className={field + ' max-w-48'}
          aria-label="Search workflows"
          placeholder="Search workflows"
          value={filter.search}
          onChange={(e) => setFilter({ ...filter, search: e.target.value })}
        />
        {(['company', 'kind', 'category'] as const).map((k) => (
          <select
            key={k}
            className={field + ' max-w-44'}
            aria-label={'Filter ' + k}
            value={filter[k]}
            onChange={(e) => setFilter({ ...filter, [k]: e.target.value })}
          >
            <option value="">
              {{ company: 'All companies', kind: 'All documents', category: 'All categories' }[k]}
            </option>
            {(k === 'company'
              ? [...companies]
              : k === 'kind'
                ? Object.entries(kinds)
                : [...new Set(workflows.map((w) => w.config.category))].map((c) => [c, c])
            ).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        ))}
        <label>
          <input
            type="checkbox"
            checked={filter.archived}
            onChange={(e) => setFilter({ ...filter, archived: e.target.checked })}
          />{' '}
          Include archived
        </label>
        <div className="flex-1" />
        <IconButton icon={RefreshCw} label="Refresh workflows" onClick={() => query.refetch()} />
        <Button size="sm" disabled={!profiles.length} onClick={() => open('New')}>
          <Plus />
          New workflow
        </Button>
      </fieldset>
      {!profiles.length && (
        <p className="rounded border p-3">
          Add an Odoo connection and map its accounts in Settings to get started.
        </p>
      )}
      <div className="flex flex-col gap-3 lg:flex-row items-start">
        <div className="w-full min-w-0 flex-1 overflow-auto rounded-md border">
          <table className="w-full text-left">
            <thead className="bg-muted">
              <tr>
                {['Workflow', 'Company', 'Journal', 'Account'].map((t) => (
                  <th key={t} className="p-2 font-medium">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((w) => (
                <tr
                  className={
                    'border-t cursor-pointer hover:bg-muted/60 ' + (w === current ? 'bg-muted' : '')
                  }
                  key={w.id}
                  onClick={() => {
                    if (!busy && w !== current) open(w.archived ? 'History' : 'Run', w.id)
                  }}
                >
                  <td className="p-2">
                    <button className="text-left font-medium hover:underline" disabled={busy}>
                      {w.config.name}
                    </button>
                    <p className="text-muted-foreground">
                      {kinds[w.config.kind]} · {w.config.category}
                      {w.archived ? ' · Archived' : ''}
                    </p>
                  </td>
                  <td className="p-2">
                    {w.companyName}
                    <p className="text-muted-foreground">{profileName(w)}</p>
                  </td>
                  <td className="p-2">{w.journalName}</td>
                  <td className="p-2">{w.accountName}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t p-2 text-muted-foreground">
            {rows.length ? rows.length + ' workflows' : 'No matching workflows'}
          </p>
        </div>
        {panel && (
          <aside className={stack + ' w-full lg:w-[420px] bg-card border rounded-md p-3'}>
            <div className="flex items-center gap-1">
              <h2 className="mr-auto text-sm font-medium">{current?.config.name || 'New workflow'}</h2>
              {current && (
                <>
                  <IconButton
                    disabled={busy}
                    label="Duplicate workflow"
                    icon={Copy}
                    onClick={() => open('Copy', current.id)}
                  />
                  <IconButton
                    disabled={busy}
                    label={current.archived ? 'Restore workflow' : 'Archive workflow'}
                    icon={current.archived ? Undo2 : Archive}
                    onClick={() =>
                      save({
                        op: 'archive',
                        id: current.id,
                        revision: current.revision,
                        archived: !current.archived,
                      })
                    }
                  />
                </>
              )}
              <IconButton
                disabled={busy}
                label="Close panel"
                icon={X}
                onClick={() => setPanel(undefined)}
              />
            </div>
            {current && (
              <div className="flex gap-1 border-b pb-2">
                {modes.map(([m, Icon]) => (
                  <Button
                    key={m}
                    size="xs"
                    disabled={busy || (current.archived && m !== 'History')}
                    variant={mode === m ? 'secondary' : 'ghost'}
                    onClick={() => open(m, current.id)}
                  >
                    <Icon />
                    {m}
                  </Button>
                ))}
              </div>
            )}
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            {current && mode === 'History' ? (
              <Runs workspace={workspace} id={current.id} />
            ) : current && mode === 'Run' ? (
              <Runner
                key={current.id + current.revision}
                workspace={workspace}
                workflow={current}
                inventory={data}
                setBusy={setBusy}
              />
            ) : (
              <Editor
                key={panel.id + mode}
                workspace={workspace}
                inventory={data}
                initial={current}
                copy={mode === 'Copy'}
                save={save}
                busy={busy}
              />
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
function Runs({ workspace, id }: { workspace: string; id: string }) {
  const query = useQuery({
    queryKey: ['workflow-history', workspace, id],
    queryFn: () => request<Run[]>(workspace, { op: 'history', id }),
    gcTime: 0,
    retry: false,
  })
  return (
    <>
      <div className="flex items-center justify-between">
        Latest 100 submissions
        <IconButton label="Refresh history" icon={RefreshCw} onClick={() => query.refetch()} />
      </div>
      {query.error?.message}
      {query.data?.length === 0 && 'No submissions yet.'}
      {query.data?.map((r) => (
        <div key={r.id} className="space-y-1 border-t pt-2">
          <p className="font-medium">
            {r.reference} · {r.stage} {r.moveId && ' · #' + r.moveId}
          </p>
          <p>
            {r.snapshot.companyName} · {r.snapshot.partnerName} · {r.snapshot.total}{' '}
            {r.snapshot.currency}
          </p>
          <p>{r.message}</p>
          <p className="text-muted-foreground">{new Date(r.createdAt).toLocaleString()}</p>
        </div>
      ))}
    </>
  )
}
function Editor({
  workspace,
  inventory,
  initial,
  copy,
  busy,
  save,
}: {
  workspace: string
  inventory: Inventory
  initial?: Workflow
  copy: boolean
  busy: boolean
  save: (v: Record<string, unknown>) => void
}) {
  const [c, set] = useState<WorkflowConfig>(
    initial
      ? {
          ...initial.config,
          aiId: extractionId(initial.config, inventory.providers),
          prompt: initial.config.prompt || accountingPrompt,
          name: initial.config.name + (copy ? ' copy' : ''),
        }
      : {
          name: '',
          category: 'Accounting',
          connectionId: inventory.profiles[0]?.id ?? '',
          company: 0,
          kind: 'in_invoice',
          journal: 0,
          account: 0,
          partner: null,
          paymentJournal: null,
          method: null,
          aiId: extractionId({ aiId: null }, inventory.providers),
          prompt: accountingPrompt,
          attach: true,
        },
  )
  const p = inventory.profiles.find((v) => v.id === c.connectionId)
  const { companies, cat, loading, error } = useOptions(workspace, p, c.company)
  const [partner, setPartner] = useState<Choice | null>(
    initial?.config.partner ? { id: initial.config.partner, name: initial.partnerName } : null,
  )
  function change(fields: Partial<WorkflowConfig>) {
    set({ ...c, ...fields })
  }
  function reset(connectionId: string, company: number, kind: EntryKind) {
    const map = inventory.profiles
      .find((v) => v.id === connectionId)
      ?.mappings.find((m) => m.company === company)
    setPartner(null)
    change({
      connectionId,
      company,
      kind,
      account: (kind.startsWith('out_') ? map?.income : map?.expense) || 0,
      partner: null,
      journal: 0,
      paymentJournal: null,
      method: null,
    })
  }
  const sale = c.kind.startsWith('out_')
  const banks = cat?.journals.filter((j) => ['bank', 'cash'].includes(j.type)) ?? []
  const bank = banks.find((j) => j.id === c.paymentJournal)
  const defaults = accountingFormat(c.kind, {
    currency: cat?.currency.name,
    account: (sale ? cat?.income : cat?.expense)?.find((a) => a.id === c.account)?.name,
    journal: cat?.journals.find((j) => j.id === c.journal)?.name,
    bank: bank?.name,
    method: bank && [...bank.inbound, ...bank.outbound].find((m) => m.id === c.method)?.name,
    partner: partner?.name,
  })
  function loadBuchaa() {
    const find = <T extends Choice>(rows: T[], name: string) => {
      const matches = rows.filter((r) => r.name.toLowerCase() === name.toLowerCase())
      return matches.length === 1 ? matches[0] : undefined
    }
    const payment = find(banks, 'Bank')
    change({
      prompt: accountingPrompt,
      outputFormat: buchaaFormat,
      journal: find(cat?.journals.filter((j) => j.type === 'sale') ?? [], 'H. Buchaa Sales')?.id ?? 0,
      account: find(cat?.income ?? [], '460003 H. Buchaa - Income')?.id ?? 0,
      paymentJournal: payment?.id ?? null,
      method: find(payment?.inbound ?? [], 'Manual Payment')?.id ?? null,
    })
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (p && cat)
          save({
            op: 'save',
            connectionRevision: p.revision,
            config: {
              ...c,
              prompt: c.prompt.trim() || accountingPrompt,
              outputFormat: c.outputFormat ?? defaults,
            },
            ...(initial && !copy ? { id: initial.id, revision: initial.revision } : {}),
          })
      }}
    >
      <fieldset disabled={busy} className={stack}>
        {copy && <strong>New copy</strong>}
        <label>
          Workflow name
          <input
            className={field}
            maxLength={160}
            required
            value={c.name}
            onChange={(e) => change({ name: e.target.value })}
          />
        </label>
        <div className={pair}>
          <label>
            Category
            <input
              className={field}
              maxLength={160}
              required
              value={c.category}
              onChange={(e) => change({ category: e.target.value })}
            />
          </label>
          <label>
            Document
            <select
              className={field}
              value={c.kind}
              onChange={(e) => reset(c.connectionId, c.company, e.target.value as EntryKind)}
            >
              {Object.entries(kinds).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className={pair}>
          <label>
            Connection
            <select
              className={field}
              required
              value={c.connectionId}
              onChange={(e) => reset(e.target.value, 0, c.kind)}
            >
              {inventory.profiles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <Pick
            label="Company"
            items={companies}
            value={c.company}
            onChange={(v) => reset(c.connectionId, v, c.kind)}
            required
          />
        </div>
        {loading && <p>Loading Odoo options…</p>}
        {error && <p role="alert">{error}</p>}
        {cat && p && (
          <>
            <Pick
              label={sale ? 'Sales journal' : 'Purchase journal'}
              items={cat.journals.filter((j) => j.type === (sale ? 'sale' : 'purchase'))}
              value={c.journal}
              onChange={(journal) => change({ journal })}
              required
            />
            <Pick
              label={sale ? 'Income account' : 'Expense account'}
              items={sale ? cat.income : cat.expense}
              value={c.account}
              onChange={(account) => change({ account })}
              required
            />
            <Partner
              key={p.id + c.company}
              p={p}
              workspace={workspace}
              company={c.company}
              selected={partner}
              onChange={(v) => {
                setPartner(v)
                change({ partner: v?.id ?? null })
              }}
            />
            <div className={pair}>
              <Pick
                label="Payment journal"
                items={banks}
                value={c.paymentJournal}
                onChange={(v) => change({ paymentJournal: v || null, method: null })}
              />
              {bank && (
                <Pick
                  label="Payment method"
                  items={['out_invoice', 'in_refund'].includes(c.kind) ? bank.inbound : bank.outbound}
                  required
                  value={c.method}
                  onChange={(v) => change({ method: v || null })}
                />
              )}
            </div>
            <label>
              AI extraction
              <select
                className={field}
                value={c.aiId ?? (c.manualExtraction ? '' : 'auto')}
                onChange={(e) =>
                  change({
                    aiId: e.target.value === 'auto' ? null : e.target.value || null,
                    manualExtraction: !e.target.value,
                  })
                }
              >
                {!extractionId({ aiId: null }, inventory.providers) && (
                  <option value="auto">Automatic · waiting for openai-key</option>
                )}
                {c.aiId && !inventory.providers.some((ai) => ai.id === c.aiId) && (
                  <option disabled value={c.aiId}>
                    Saved connection unavailable
                  </option>
                )}
                <option value="">Manual entry</option>
                {inventory.providers.map((ai) => (
                  <option key={ai.id} value={ai.id}>
                    {ai.name} · {ai.model}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Extraction prompt
              <textarea
                rows={12}
                maxLength={4000}
                className="mt-1 w-full rounded border bg-background p-2 text-xs"
                value={c.prompt}
                placeholder={accountingPrompt}
                onChange={(e) => change({ prompt: e.target.value })}
              />
            </label>
            <label>
              Output format
              <textarea
                rows={20}
                maxLength={6000}
                required
                spellCheck={false}
                className="mt-1 w-full rounded border bg-background p-2 font-mono text-xs"
                value={c.outputFormat ?? defaults}
                onChange={(e) => change({ outputFormat: e.target.value })}
              />
            </label>
            <p className="text-muted-foreground">
              Keep the field labels. Enter fixed values after them. Leave values blank for extraction.
              The Product block repeats for each line.
            </p>
            <div className="flex gap-1 flex-wrap">
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => change({ outputFormat: undefined })}
              >
                Use mapped defaults
              </Button>
              {c.kind === 'out_invoice' && (
                <Button type="button" size="xs" variant="outline" onClick={loadBuchaa}>
                  Use H. Buchaa preset
                </Button>
              )}
            </div>
            {c.outputFormat === buchaaFormat && (!c.method || !c.account || !c.journal) && (
              <p role="alert">
                Select the matching Odoo account, sales journal and bank method above for Post + payment.
              </p>
            )}
            <label>
              <input
                type="checkbox"
                checked={c.attach}
                onChange={(e) => change({ attach: e.target.checked })}
              />{' '}
              Attach source documents by default
            </label>
            <Button size="sm" type="submit">
              {busy ? 'Validating…' : 'Save workflow'}
            </Button>
          </>
        )}
      </fieldset>
    </form>
  )
}
