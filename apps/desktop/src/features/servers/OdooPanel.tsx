import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  ArrowUpCircle,
  ExternalLink,
  Ellipsis,
  Cloud,
  Boxes,
  CalendarClock,
  Trash2,
  Wrench,
  CloudUpload,
  Download,
  Globe,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  X,
} from 'lucide-react'
import { IconButton } from '@/components/common/IconButton'
import { Button } from '@/components/ui/button'
import type { ManagedServer } from './types'
import { odooRequest, type Details, type OdooInventory, type OdooRequest } from './odoo'

type Instance = OdooInventory['instances'][number]
type Backup = OdooInventory['backups'][number]
type Panel =
  | { kind: 'create' }
  | { kind: 'restore' | 'upgrade' | 'deleteBackup'; backup: Backup }
  | {
      kind: 'manage' | 'configure' | 'domain' | 'deleteInstance' | 'schedule' | 'repair'
      instance: Instance
    }
const labels = {
  manage: 'Manage instance',
  rename: 'Rename instance',
  open: 'Open Odoo',
  addons: 'Extra addons',
  master: 'Reset master password',
  logs: 'Instance logs',
  storage: 'Cloudflare R2',
  mirror: 'Copy to R2',
  options: 'All options',
  applyOptions: 'Save options',
  deleteInstance: 'Delete instance',
  deleteBackup: 'Delete backup',
  repair: 'Repair web assets',
  schedule: 'Schedule backups',
  create: 'Install instance',
  restore: 'Restore as new instance',
  upgrade: 'Upgrade database',
  configure: 'Configuration',
  domain: 'Set domain',
  backup: 'Create backup',
  upload: 'Upload backup',
  download: 'Download backup',
  list: 'Refresh',
}
const field = 'mt-1 block h-8 w-full rounded-md border bg-background px-2 text-xs'
const cell = 'max-w-56 truncate px-2 py-2'
function size(bytes: number) {
  return bytes >= 1073741824
    ? (bytes / 1073741824).toFixed(2) + ' GiB'
    : (bytes / 1048576).toFixed(2) + ' MiB'
}

export function OdooPanel({ workspaceId, server }: { workspaceId: string; server: ManagedServer }) {
  const [scheduled, setScheduled] = useState(false)
  const [backups, showBackups] = useState(false)
  const [search, setSearch] = useState('')
  const [panel, setPanel] = useState<Panel | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const key = ['odoo', workspaceId, server.id, server.updatedAt]
  const cache = useQueryClient()
  const serverId = server.id
  function call(request: OdooRequest) {
    if (!window.desktopManagedServers) throw new Error('Desktop bridge unavailable.')
    return window.desktopManagedServers.odoo(workspaceId, request)
  }
  const directory = useQuery({
    queryKey: key,
    queryFn: async () => {
      const result = await call({ serverId, op: 'list' })
      if (!result.inventory) throw new Error('Invalid Odoo inventory.')
      return result.inventory
    },
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  // Keep administrator credentials out of React Query's mutation cache.
  const [pending, setPending] = useState<OdooRequest['op'] | null>(null)
  async function run(input: unknown) {
    if (pending) return
    setMessage('')
    setError('')
    const parsed = odooRequest.safeParse(input)
    if (!parsed.success) {
      setError('Check ' + parsed.error.issues.map((i) => i.path.join('.')).join(', ') + '.')
      return
    }
    const { op } = parsed.data
    setPending(op)
    try {
      const result = await call(parsed.data)
      if (result.canceled) {
        setMessage('Operation canceled.')
        return
      }
      if (op === 'open') return
      setMessage(
        labels[op] +
          ' completed.' +
          (op === 'restore' || op === 'upgrade'
            ? ' Scheduled jobs are disabled. Review email, payments and integrations before enabling them.'
            : op === 'repair'
              ? ' Reload Odoo with Ctrl+F5.'
              : ''),
      )
      setPanel(null)
      setSearch('')
      if (!['mirror', 'download', 'deleteBackup', 'schedule'].includes(op)) setScheduled(false)
      showBackups(['backup', 'upload', 'download', 'deleteBackup', 'mirror'].includes(op))
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Odoo operation failed.')
    } finally {
      if (op !== 'download' && op !== 'open') await cache.invalidateQueries({ queryKey: key })
      setPending(null)
    }
  }
  function open(next: Panel | null) {
    setError('')
    setMessage('')
    setPanel(next)
  }
  function switchView(value: boolean) {
    setScheduled(false)
    showBackups(value)
    setSearch('')
    open(null)
  }
  const data = directory.isError ? undefined : directory.data
  const rows = backups
    ? data?.backups.filter((b) => !scheduled || b.scheduled)
    : data?.instances.filter((r) => !scheduled || r.schedule)
  const visible = rows?.filter((row) =>
    Object.values(row).join(' ').toLowerCase().includes(search.toLowerCase()),
  )
  const busy = pending !== null
  const unavailable = !data || Boolean(data.dockerWarning)
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={busy}
          variant={!backups && !scheduled ? 'secondary' : 'ghost'}
          aria-pressed={!backups && !scheduled}
          onClick={() => switchView(false)}
        >
          <Boxes />
          Instances · {data?.instances.length ?? '—'}
        </Button>
        <Button
          size="sm"
          disabled={busy}
          variant={backups && !scheduled ? 'secondary' : 'ghost'}
          aria-pressed={backups && !scheduled}
          onClick={() => switchView(true)}
        >
          <Archive />
          Backups · {data?.backups.length ?? '—'}
        </Button>
        <Button
          size="sm"
          disabled={busy}
          variant={scheduled ? 'secondary' : 'ghost'}
          aria-pressed={scheduled}
          onClick={() => {
            switchView(false)
            setScheduled(true)
          }}
        >
          <CalendarClock />
          Schedules · {data?.instances.filter((i) => i.schedule).length ?? '—'}
        </Button>
        {scheduled && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              showBackups(!backups)
              open(null)
              setSearch('')
            }}
          >
            {backups ? 'View schedules' : 'View scheduled ZIPs'}
          </Button>
        )}
        <input
          type="search"
          aria-label="Search Odoo"
          placeholder="Search Odoo"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-7 w-40 rounded-md border bg-background px-2"
        />
        <div className="flex-1" />
        <IconButton
          icon={RefreshCw}
          label="Refresh Odoo"
          disabled={busy || directory.isFetching}
          onClick={() => void directory.refetch()}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={!data || busy}
          onClick={() => run({ op: 'upload', serverId })}
        >
          <CloudUpload />
          Upload ZIP
        </Button>
        <Button size="sm" disabled={unavailable || busy} onClick={() => open({ kind: 'create' })}>
          <Plus />
          New instance
        </Button>
      </div>
      {data?.dockerWarning && (
        <p role="alert" className="rounded border bg-muted p-2">
          {data.dockerWarning} Backup uploads and downloads remain available.
        </p>
      )}
      {(error || directory.error) && (
        <p
          role="alert"
          className="break-words rounded border border-destructive/40 bg-destructive/5 p-2 text-destructive"
        >
          {error || directory.error?.message}
        </p>
      )}
      {(message || busy || directory.isFetching) && (
        <p role="status" className="flex items-center gap-2 rounded border bg-muted/50 p-2">
          {busy ? (
            <>
              <RefreshCw size={14} className="animate-spin" />
              {labels[pending]} in progress. Keep this server open. Large transfers and image pulls may
              take several minutes.
            </>
          ) : (
            message || 'Loading Odoo…'
          )}
        </p>
      )}
      {!!data?.skipped && (
        <p role="alert">
          {data.skipped} incomplete or unsupported records skipped. Check server manifests.
        </p>
      )}
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-[1_1_410px] space-y-2">
          <div className="max-h-[52vh] overflow-auto rounded-md border">
            <table className="w-full whitespace-nowrap text-left">
              <thead className="sticky top-0 bg-muted">
                <tr>
                  {(backups
                    ? ['Backup', 'Odoo', 'Created', 'Size', 'Addons', 'Actions']
                    : ['Instance', 'Odoo', 'State', 'Local port', 'Domain', 'Actions']
                  ).map((h) => (
                    <th key={h} className="px-2 py-1.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible?.map((row) => (
                  <tr key={row.id} className="border-t hover:bg-muted/50">
                    <td className={cell} title={row.name + ' · ' + row.id}>
                      <div className="truncate font-medium">{row.name}</div>
                      <span className="text-[11px] text-muted-foreground">
                        {'source' in row ? row.source + ' · ' : ''}
                        {row.id.slice(0, 8)}
                        {row.r2 && (
                          <span className="block" title={row.r2}>
                            R2 · {row.r2}
                          </span>
                        )}
                        {'sha256' in row && row.scheduled && ' · Scheduled'}
                        {'source' in row && row.schedule && (
                          <span className="block">
                            {[row.schedule, ...(row.schedule.additional ?? [])].map((slot) => (
                              <span key={slot.day + slot.time} className="block">
                                {slot.day} {slot.time} UTC
                              </span>
                            ))}
                            Keep {row.schedule.keep}
                            {row.schedule.last && (
                              <span
                                className={
                                  row.schedule.last.state === 'failed'
                                    ? 'block text-destructive'
                                    : 'block'
                                }
                              >
                                {row.schedule.last.state} ·{' '}
                                {new Date(row.schedule.last.at).toLocaleString()}
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className={cell}>{row.version}</td>
                    {'sha256' in row ? (
                      <>
                        <td className={cell} title={'SHA-256 ' + row.sha256}>
                          {new Date(row.created).toLocaleString()}
                        </td>
                        <td className={cell}>{size(row.size)}</td>
                        <td className={cell}>{row.addons ? 'Included' : '—'}</td>
                        <td>
                          <div className="flex">
                            <IconButton
                              icon={Download}
                              label="Download ZIP"
                              disabled={busy}
                              onClick={() => run({ op: 'download', serverId, id: row.id })}
                            />
                            {row.instanceId &&
                              data?.instances.some((i) => i.id === row.instanceId && i.r2) && (
                                <IconButton
                                  icon={Cloud}
                                  label="Copy to R2"
                                  disabled={busy}
                                  onClick={() =>
                                    run({ op: 'mirror', serverId, id: row.instanceId, backupId: row.id })
                                  }
                                />
                              )}
                            {['18.0', '19.0'].includes(row.version) && (
                              <IconButton
                                icon={ArrowUpCircle}
                                label={row.addons ? 'Upgrade requires a ZIP without extra addons' : 'Upgrade database'}
                                disabled={busy || unavailable || row.addons}
                                onClick={() => open({ kind: 'upgrade', backup: row })}
                              />
                            )}
                            <IconButton
                              icon={RotateCcw}
                              label="Restore as new instance"
                              disabled={busy || unavailable}
                              onClick={() => open({ kind: 'restore', backup: row })}
                            />
                            <IconButton
                              icon={Trash2}
                              label="Delete backup"
                              disabled={busy}
                              onClick={() => open({ kind: 'deleteBackup', backup: row })}
                            />
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className={cell}>
                          <span
                            className={
                              row.state === 'running'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-muted-foreground'
                            }
                          >
                            {row.state}
                          </span>
                        </td>
                        <td className={cell} title={'127.0.0.1:' + row.port}>
                          {row.port}
                        </td>
                        <td className={cell} title={row.domain}>
                          {row.domain ? (
                            <button
                              className="inline-flex items-center gap-1 underline"
                              disabled={busy}
                              onClick={() => run({ serverId, id: row.id, op: 'open' })}
                            >
                              {row.domain}
                              <ExternalLink size={12} />
                            </button>
                          ) : (
                            'Private'
                          )}
                        </td>
                        <td>
                          <div className="flex">
                            <IconButton
                              icon={Ellipsis}
                              label="Manage instance"
                              disabled={busy || !['running', 'exited'].includes(row.state)}
                              onClick={() => open({ kind: 'manage', instance: row })}
                            />
                            <IconButton
                              icon={Archive}
                              label="Back up with addons"
                              disabled={busy || !['running', 'exited'].includes(row.state)}
                              onClick={() => run({ op: 'backup', serverId, id: row.id })}
                            />
                            <IconButton
                              icon={Settings2}
                              label="Configure Odoo"
                              disabled={busy || row.state !== 'running' || !row.settings}
                              onClick={() => open({ kind: 'configure', instance: row })}
                            />
                            <IconButton
                              icon={Globe}
                              label="Set domain"
                              disabled={busy || row.state !== 'running' || !!row.domain}
                              onClick={() => open({ kind: 'domain', instance: row })}
                            />
                            <IconButton
                              icon={CalendarClock}
                              label="Schedule backups"
                              disabled={
                                busy || (!row.schedule && !['running', 'exited'].includes(row.state))
                              }
                              onClick={() => open({ kind: 'schedule', instance: row })}
                            />
                            <IconButton
                              icon={Wrench}
                              label="Repair web assets"
                              disabled={busy || row.state !== 'running'}
                              onClick={() => open({ kind: 'repair', instance: row })}
                            />
                            <IconButton
                              icon={Trash2}
                              label={row.source === 'Orbit' ? 'Delete in Orbit' : 'Delete instance'}
                              disabled={
                                busy ||
                                row.source === 'Orbit' ||
                                ![
                                  'running',
                                  'exited',
                                  'deleting',
                                  'created',
                                  'paused',
                                  'restarting',
                                ].includes(row.state)
                              }
                              onClick={() => open({ kind: 'deleteInstance', instance: row })}
                            />
                          </div>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {visible && !visible.length && (
              <p className="p-4 text-muted-foreground">
                {search
                  ? 'No matches.'
                  : scheduled
                    ? backups
                      ? 'No scheduled ZIPs yet.'
                      : 'Use the calendar icon on an instance to add a schedule.'
                    : backups
                      ? 'No remote backups. Upload a ZIP or back up an instance.'
                      : 'No managed instances. Install Odoo or upload a backup.'}
              </p>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {backups
              ? 'Private storage on this server · ZIP up to 20 GiB · Download a separate copy for disaster recovery. Backups contain sensitive data.'
              : 'Studio and Orbit instances · Loopback ports only · Backups temporarily stop Odoo and include its database, filestore and extra addons.'}
          </p>
        </div>
        {panel?.kind === 'manage' && (
          <Management
            key={panel.instance.id}
            instance={panel.instance}
            workspaceId={workspaceId}
            serverId={serverId}
            busy={busy}
            close={() => open(null)}
            submit={(values) => run({ ...values, id: panel.instance.id, serverId })}
          />
        )}
        {panel &&
          panel.kind !== 'manage' &&
          data &&
          (!unavailable || panel.kind === 'deleteBackup' || panel.kind === 'schedule') && (
            <OdooForm
              key={
                panel.kind +
                ('instance' in panel ? panel.instance.id : 'backup' in panel ? panel.backup.id : '')
              }
              archives={data.backups}
              panel={panel}
              busy={busy}
              close={() => open(null)}
              submit={(values) => run({ ...values, serverId })}
            />
          )}
      </div>
    </div>
  )
}

function OdooForm({
  archives,
  panel,
  busy,
  close,
  submit,
}: {
  archives: Backup[]
  panel: Panel
  busy: boolean
  close: () => void
  submit: (v: Record<string, unknown>) => void
}) {
  const op = panel.kind
  const [method, setMethod] = useState(
    panel.kind === 'upgrade' && panel.backup.version === '19.0' ? 'official' : '',
  )
  const official = method === 'official'
  const instance = 'instance' in panel ? panel.instance : null
  const schedule = instance?.schedule
  const [day, setDay] = useState<string>(schedule?.day ?? 'daily')
  const [additional, setAdditional] = useState<{ day: string; time: string }[]>(
    schedule?.additional ?? [],
  )
  const target = 'backup' in panel ? panel.backup : instance
  const deleting = op === 'deleteBackup' || op === 'deleteInstance'
  const settings = 'instance' in panel ? panel.instance.settings : null
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (deleting)
      submit({
        op,
        id: target?.id,
        confirm: f.get('confirm'),
        ...(op === 'deleteInstance' ? { finalBackup: f.has('finalBackup') } : {}),
      })
    else if (op === 'repair') submit({ op, id: instance?.id, backupId: f.get('backupId') || null })
    else if (op === 'schedule')
      submit({
        op,
        id: instance?.id,
        settings:
          day === 'off'
            ? null
            : {
                day,
                time: f.get('time'),
                ...(additional.length ? { additional } : {}),
                keep: Number(f.get('keep')),
              },
      })
    else if (op === 'configure' && 'instance' in panel)
      submit({
        op,
        id: panel.instance.id,
        settings: {
          workers: Number(f.get('workers')),
          cron: Number(f.get('cron')),
          timeout: Number(f.get('timeout')),
          log: f.get('log'),
        },
      })
    else if (op === 'domain' && 'instance' in panel)
      submit({ op, id: panel.instance.id, email: f.get('email'), domain: f.get('domain') })
    else if (panel.kind === 'upgrade')
      submit({
        op, id: panel.backup.id, name: f.get('name'), source: panel.backup.version,
        target: panel.backup.version === '18.0' ? '19.0' : '20.0',
        resultId: official ? null : method || null,
        ...(official && {
          official: { contract: f.get('contract'), mode: f.get('mode'), consent: f.has('consent') },
        }),
      })
    else if (panel.kind === 'restore') submit({ op, id: panel.backup.id, name: f.get('name') })
    else
      submit({
        op,
        name: f.get('name'),
        version: f.get('version'),
        login: f.get('login'),
        password: f.get('password'),
      })
  }
  return (
    <form onSubmit={save} className="w-80 max-w-full rounded-md border bg-background p-3">
      <div className="mb-2 flex items-center justify-between font-semibold">
        {labels[op]}
        <IconButton icon={X} label="Close Odoo form" disabled={busy} onClick={close} />
      </div>
      <fieldset className="flex flex-col gap-3" disabled={busy}>
        {'instance' in panel && (
          <p className="truncate text-muted-foreground">
            {panel.instance.name} · Odoo {panel.instance.version}
          </p>
        )}
        {(op === 'create' || op === 'restore' || op === 'upgrade') && (
          <label>
            Instance name
            <input
              className={field}
              name="name"
              required
              minLength={2}
              maxLength={60}
              placeholder="Company ERP"
            />
          </label>
        )}
        {op === 'create' && (
          <>
            <label>
              Official Odoo image
              <select name="version" className={field} defaultValue="19.0">
                {[20, 19, 18, 17, 16].map((n) => (
                  <option key={n} value={n + '.0'}>
                    odoo:{n}.0
                  </option>
                ))}
              </select>
            </label>
            <label>
              Administrator email
              <input type="email" name="login" className={field} required />
            </label>
            <label>
              Administrator password
              <input
                type="password"
                autoComplete="new-password"
                name="password"
                className={field}
                minLength={14}
                maxLength={256}
                required
                placeholder="At least 14 characters"
              />
            </label>
            <p className="text-muted-foreground">
              Requires a published image tag, root SSH and Docker. A private PostgreSQL 16 database will
              be created.
            </p>
          </>
        )}
        {panel.kind === 'upgrade' && (
          <>
            <strong>{panel.backup.version} → {panel.backup.version === '18.0' ? '19.0' : '20.0'} · {panel.backup.name}</strong>
            <p>Creates a new, private Community instance. Original ZIP stays unchanged. No extra addons or pending module updates.</p>
            <label>
              Migration method
              <select className={field} name="resultId" value={method} onChange={e=>setMethod(e.target.value)}>
                {panel.backup.version === '19.0' && (
                  <option value="official">Odoo upgrade service · contract required</option>
                )}
                <option value="">Local OCA OpenUpgrade</option>
                {archives.filter(a => !a.addons && a.version === (panel.backup.version === '18.0' ? '19.0' : '20.0')).map(a =>
                  <option key={a.id} value={a.id}>Import {a.version} · {a.name} · {a.id.slice(0,8)} · {new Date(a.created).toLocaleString()}</option>
                )}
              </select>
            </label>
            {official && (
              <>
                <label>Odoo subscription code
                  <input className={field} name="contract" type="password" required autoComplete="off"
                    pattern="[A-Za-z0-9][A-Za-z0-9_\-]{2,79}" />
                </label>
                <label>Upgrade request
                  <select className={field} name="mode">
                    <option value="test">Test · neutralized database</option>
                    <option value="production">Production · after successful testing</option>
                  </select>
                </label>
                <p>Requires an eligible contract. Production requests may affect your subscription. Keep Studio open.</p>
                <label><input required name="consent" type="checkbox" /> I authorize sending the full database including sensitive data and my contract code to upgrade.odoo.com. The original filestore stays on this server.</label>
              </>
            )}
            {method && !official && <p>Selected upgraded ZIP · {method}</p>}
            {!method && panel.backup.version === '19.0' && <p className="text-destructive">
              The bundled OCA revision lacks 20.0 base coverage. Upload a complete, externally upgraded 20.0 ZIP first, or configure a reviewed compatible OCA revision.
            </p>}
            <p className="text-muted-foreground">Local migration downloads OCA code and checks module coverage. For external upgrades, select the matching upgraded ZIP with filestore.</p>
            <label><input required type="checkbox" /> I trust the selected backups and will verify the new database before use.</label>
          </>
        )}
        {panel.kind === 'restore' && (
          <p className="text-muted-foreground">
            Restore {panel.backup.name} · {panel.backup.id.slice(0, 8)} into a new Odoo{' '}
            {panel.backup.version} instance. Existing logins are retained. Only use trusted backups. SQL
            and addons can execute code.
          </p>
        )}
        {deleting && target && (
          <>
            <p className="text-destructive">
              {instance
                ? 'Permanently remove both containers, database, files, addons, configuration, schedule and Studio route. Existing local backups and R2 objects are kept.'
                : 'Permanently remove ' + target.name + ' from remote backup storage.'}
            </p>
            {instance && instance.state !== 'deleting' && (
              <label>
                <input type="checkbox" name="finalBackup" defaultChecked /> Create a final backup first
              </label>
            )}
            <label>
              Type <strong>{target.id.slice(0, 8)}</strong> to confirm
              <input
                className={field}
                required
                autoComplete="off"
                name="confirm"
                pattern={target.id.slice(0, 8)}
              />
            </label>
          </>
        )}
        {op === 'schedule' && (
          <>
            <label>
              Frequency
              <select className={field} value={day} onChange={(e) => setDay(e.target.value)}>
                <option value="off">Off</option>
                <option value="daily">Daily</option>
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                  <option key={d} value={d}>
                    Weekly · {d}
                  </option>
                ))}
              </select>
            </label>
            {day !== 'off' && (
              <>
                <label>
                  Time (UTC)
                  <input
                    className={field}
                    name="time"
                    required
                    type="time"
                    defaultValue={schedule?.time ?? '02:00'}
                  />
                </label>
                {additional.map((slot, index) => (
                  <div className="flex items-center gap-1" key={index}>
                    <select
                      aria-label={'Frequency ' + (index + 2)}
                      className={field}
                      value={slot.day}
                      onChange={(e) =>
                        setAdditional(
                          additional.map((s, i) => (i === index ? { ...s, day: e.target.value } : s)),
                        )
                      }
                    >
                      {['daily', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                    <input
                      required
                      type="time"
                      className={field}
                      aria-label={'UTC time ' + (index + 2)}
                      value={slot.time}
                      onChange={(e) =>
                        setAdditional(
                          additional.map((s, i) => (i === index ? { ...s, time: e.target.value } : s)),
                        )
                      }
                    />
                    <IconButton
                      icon={X}
                      label="Remove time"
                      onClick={() => setAdditional(additional.filter((_, i) => i !== index))}
                    />
                  </div>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  type="button"
                  disabled={additional.length >= 23}
                  onClick={() => setAdditional([...additional, { day, time: '' }])}
                >
                  <Plus />
                  Add time (UTC)
                </Button>
                <label>
                  Scheduled backups to keep
                  <input
                    className={field}
                    type="number"
                    name="keep"
                    min={1}
                    max={90}
                    defaultValue={schedule?.keep ?? 7}
                    required
                  />
                </label>
                <p>
                  Retention is shared across these times. Configure Cloudflare R2 under Manage instance.
                </p>
                <p>
                  Runs on this server via systemd while Studio is closed. Odoo stops briefly. After
                  success, older scheduled ZIPs for this instance are removed. Manual backups and uploads
                  are kept.
                </p>
              </>
            )}
          </>
        )}
        {op === 'repair' && (
          <>
            <p>
              Scan extra addon folders, restart Odoo and regenerate web assets on next load. Back up
              first.
            </p>
            <label>
              Missing om_account_asset module or stylesheet
              <select className={field} name="backupId">
                <option value="">Use installed files only</option>
                {archives
                  .filter((a) => a.addons && a.version === instance?.version)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} · {new Date(a.created).toLocaleString()} · {a.id.slice(0, 8)}
                    </option>
                  ))}
              </select>
            </label>
            <p>
              Only choose a trusted ZIP with compatible code if files are missing. Existing modules are
              never overwritten.
            </p>
          </>
        )}
        {op === 'configure' && settings && (
          <>
            <label>
              HTTP workers
              <input
                type="number"
                name="workers"
                className={field}
                min={0}
                max={32}
                defaultValue={settings.workers}
                required
              />
            </label>
            <label>
              Scheduled job threads
              <input
                type="number"
                name="cron"
                className={field}
                min={0}
                max={8}
                defaultValue={settings.cron}
                required
              />
            </label>
            <label>
              Request timeout (seconds)
              <input
                type="number"
                name="timeout"
                className={field}
                min={30}
                max={3600}
                defaultValue={settings.timeout}
                required
              />
            </label>
            <label>
              Log level
              <select name="log" className={field} defaultValue={settings.log}>
                {['info', 'warn', 'error', 'debug'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <p className="text-muted-foreground">
              Saving restarts Odoo and checks the login page. For advanced settings use Manage instance →
              All options.
            </p>
          </>
        )}
        {op === 'domain' && (
          <>
            <label>
              Domain
              <input className={field} name="domain" placeholder="erp.example.com" required />
            </label>
            <label>
              Certificate contact
              <input type="email" name="email" className={field} required />
            </label>
            <p className="text-muted-foreground">
              Point DNS to this server first. Requires Nginx, Certbot, ports 80 and 443, and at least one
              Odoo worker. Confirming accepts the Let’s Encrypt terms.
            </p>
          </>
        )}
        <Button type="submit" variant={deleting ? 'destructive' : 'default'} disabled={busy} size="sm">
          {deleting ? <Trash2 /> : <Save />}
          {op === 'upgrade' && method && !official ? 'Verify and create instance' : labels[op]}
        </Button>
      </fieldset>
    </form>
  )
}

const sections = ['rename', 'options', 'addons', 'logs', 'master', 'storage'] as const
function Management({
  instance,
  workspaceId,
  serverId,
  close,
  busy,
  submit,
}: {
  instance: Instance
  workspaceId: string
  serverId: string
  close: () => void
  busy: boolean
  submit: (v: Record<string, unknown>) => void
}) {
  const [section, setSection] = useState<(typeof sections)[number]>('rename')
  const [lines, setLines] = useState(200)
  const [search, setSearch] = useState('')
  const [problem, setProblem] = useState('')
  const [changes, setChanges] = useState<Record<string, string>>({})
  const [disconnect, setDisconnect] = useState(false)
  const info = useQuery<Details>({
    queryKey: ['odoo-details', workspaceId, serverId, instance.id, section, lines],
    enabled: ['logs', 'addons', 'options'].includes(section),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const request = odooRequest.parse({
        op: section,
        id: instance.id,
        serverId,
        ...(section === 'logs' ? { lines } : {}),
      })
      const result = await window.desktopManagedServers?.odoo(workspaceId, request)
      if (!result?.details) throw new Error('Instance details unavailable.')
      return result.details
    },
  })
  const data = info.data
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setProblem('')
    if (section === 'rename') submit({ op: section, name: f.get('name') })
    if (section === 'master') {
      if (f.get('password') !== f.get('repeat')) {
        setProblem('Passwords do not match.')
        return
      }
      submit({ op: section, password: f.get('password') })
    }
    if (section === 'storage')
      submit({ op: section, settings: disconnect ? null : Object.fromEntries(f) })
    if (section === 'options') submit({ op: 'applyOptions', changes })
  }
  return (
    <div className="w-[26rem] max-w-full space-y-3 rounded-md border p-3">
      <div className="flex items-center justify-between">
        <strong className="truncate">
          {instance.name} · {instance.version}
        </strong>
        <IconButton icon={X} label="Close instance management" disabled={busy} onClick={close} />
      </div>
      <div className="flex flex-wrap gap-1">
        {sections.map((k) => (
          <Button
            key={k}
            size="sm"
            variant={k === section ? 'secondary' : 'ghost'}
            disabled={busy || (instance.state !== 'running' && ['master', 'options'].includes(k))}
            onClick={() => {
              setSection(k)
              setProblem('')
              setSearch('')
            }}
          >
            {labels[k]}
          </Button>
        ))}
      </div>
      {info.isFetching && <p>Loading…</p>}
      {(info.error || problem) && (
        <p role="alert" className="text-destructive">
          {problem || info.error?.message}
        </p>
      )}
      <form key={section} onSubmit={save}>
        <fieldset className="flex flex-col gap-3" disabled={busy}>
          {section === 'rename' && (
            <label>
              Instance display name
              <input
                required
                name="name"
                className={field}
                maxLength={60}
                minLength={2}
                defaultValue={instance.name}
              />
            </label>
          )}
          {section === 'master' && (
            <>
              <p>
                Changes the Odoo database manager password and restarts Odoo. User logins stay the same.
              </p>
              <label>
                New master password
                <input
                  type="password"
                  autoComplete="new-password"
                  name="password"
                  className={field}
                  minLength={14}
                  maxLength={256}
                  required
                />
              </label>
              <label>
                Repeat master password
                <input
                  type="password"
                  autoComplete="new-password"
                  name="repeat"
                  className={field}
                  minLength={14}
                  maxLength={256}
                  required
                />
              </label>
            </>
          )}
          {section === 'storage' && (
            <>
              {instance.r2 && (
                <label>
                  <input
                    type="checkbox"
                    checked={disconnect}
                    onChange={(e) => setDisconnect(e.target.checked)}
                  />{' '}
                  Disconnect {instance.r2} and keep existing objects
                </label>
              )}
              {!disconnect && (
                <>
                  <p>
                    Requires rclone on the VPS. Use a private bucket and a bucket-scoped object
                    read/write token. ZIPs contain sensitive data.
                  </p>
                  <label>
                    Cloudflare account ID
                    <input required className={field} name="account" autoComplete="off" />
                  </label>
                  <label>
                    R2 bucket
                    <input required className={field} name="bucket" defaultValue={instance.r2 ?? ''} />
                  </label>
                  <label>
                    Access key ID
                    <input required className={field} autoComplete="off" name="access" />
                  </label>
                  <label>
                    Secret access key
                    <input
                      required
                      className={field}
                      type="password"
                      autoComplete="new-password"
                      name="secret"
                    />
                  </label>
                  <p>
                    Root-only credentials stay on the VPS. New backups also go to studio/{instance.id}/.
                    Set object expiry in R2 separately.
                  </p>
                </>
              )}
            </>
          )}
          {section === 'logs' && (
            <>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Odoo log lines"
                  className={field}
                  value={lines}
                  onChange={(e) => setLines(Number(e.target.value))}
                >
                  {[50, 100, 200, 500, 1000].map((n) => (
                    <option key={n} value={n}>
                      {n} lines
                    </option>
                  ))}
                </select>
                <IconButton
                  icon={RefreshCw}
                  label="Reload logs"
                  disabled={info.isFetching}
                  onClick={() => void info.refetch()}
                />
              </div>
              <p>Latest 96 KB. Logs can contain customer data.</p>
              {data?.kind === 'logs' && (
                <pre className="max-h-[55vh] overflow-auto rounded bg-muted p-2 text-[11px]">
                  {data.logs || 'No output.'}
                </pre>
              )}
            </>
          )}
          {(section === 'addons' || section === 'options') && (
            <input
              className={field}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={'Filter ' + section}
              aria-label={'Filter ' + section}
            />
          )}
          {data?.kind === 'addons' && (
            <>
              <p>{data.addons.length} modules found under /mnt/extra-addons</p>
              <ul className="max-h-[46vh] overflow-auto">
                {data.addons
                  .filter((p) => p.toLowerCase().includes(search.toLowerCase()))
                  .map((p) => (
                    <li key={p} className="break-all border-t py-1 font-mono">
                      {p}
                    </li>
                  ))}
              </ul>
            </>
          )}
          {data?.kind === 'options' && (
            <>
              <p>
                Image defaults and configured values. Studio-managed settings and credentials are locked.
                Saving restarts Odoo.
              </p>
              <div className="max-h-[45vh] space-y-2 overflow-auto">
                {data.options
                  .filter((o) => o.name.includes(search.toLowerCase()))
                  .map((o) => {
                    const value = changes[o.name] ?? o.value
                    function change(v: string) {
                      const next = { ...changes }
                      if (v === o.value) delete next[o.name]
                      else next[o.name] = v
                      setChanges(next)
                    }
                    return (
                      <label key={o.name} className="block font-mono">
                        {o.name}{' '}
                        <span className="text-muted-foreground">
                          {!o.editable ? 'locked' : o.explicit ? 'configured' : 'default'}
                        </span>
                        {o.choices.length && o.editable ? (
                          <select
                            className={field}
                            value={value}
                            onChange={(e) => change(e.target.value)}
                          >
                            {Array.from(new Set([o.value, ...o.choices])).map((c) => (
                              <option key={c}>{c}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            className={field}
                            value={value}
                            type={o.name === 'smtp_password' ? 'password' : 'text'}
                            autoComplete="new-password"
                            placeholder={
                              o.name === 'smtp_password' ? 'Leave blank to keep current password' : ''
                            }
                            readOnly={!o.editable}
                            onChange={(e) => change(e.target.value)}
                          />
                        )}
                      </label>
                    )
                  })}
              </div>
              <Button size="sm" type="submit" disabled={!Object.keys(changes).length}>
                Save options · {Object.keys(changes).length}
              </Button>
            </>
          )}
          {['rename', 'master', 'storage'].includes(section) && (
            <Button size="sm" type="submit">
              <Save />
              {section === 'storage'
                ? disconnect
                  ? 'Disconnect R2'
                  : 'Verify and save R2'
                : labels[section]}
            </Button>
          )}
        </fieldset>
      </form>
    </div>
  )
}
