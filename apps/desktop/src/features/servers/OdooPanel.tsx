import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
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
import { odooRequest, type OdooInventory, type OdooRequest } from './odoo'

type Instance = OdooInventory['instances'][number]
type Backup = OdooInventory['backups'][number]
type Panel =
  | { kind: 'create' }
  | { kind: 'restore' | 'deleteBackup'; backup: Backup }
  | { kind: 'configure' | 'domain' | 'deleteInstance' | 'schedule' | 'repair'; instance: Instance }
const labels = {
  deleteInstance: 'Delete instance',
  deleteBackup: 'Delete backup',
  repair: 'Repair web assets',
  schedule: 'Schedule backups',
  create: 'Install instance',
  restore: 'Restore as new instance',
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
      setMessage(
        labels[op] +
          ' completed.' +
          (op === 'restore'
            ? ' Scheduled jobs are disabled. Review email, payments and integrations before enabling them.'
            : op === 'repair'
              ? ' Reload Odoo with Ctrl+F5.'
              : ''),
      )
      setPanel(null)
      setSearch('')
      showBackups(['backup', 'upload', 'download', 'deleteBackup'].includes(op))
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Odoo operation failed.')
    } finally {
      if (op !== 'download') await cache.invalidateQueries({ queryKey: key })
      setPending(null)
    }
  }
  function open(next: Panel | null) {
    setError('')
    setMessage('')
    setPanel(next)
  }
  function switchView(value: boolean) {
    showBackups(value)
    setSearch('')
    open(null)
  }
  const data = directory.isError ? undefined : directory.data
  const rows = backups ? data?.backups : data?.instances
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
          variant={!backups ? 'secondary' : 'ghost'}
          aria-pressed={!backups}
          onClick={() => switchView(false)}
        >
          <Boxes />
          Instances · {data?.instances.length ?? '—'}
        </Button>
        <Button
          size="sm"
          disabled={busy}
          variant={backups ? 'secondary' : 'ghost'}
          aria-pressed={backups}
          onClick={() => switchView(true)}
        >
          <Archive />
          Backups · {data?.backups.length ?? '—'}
        </Button>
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
                        {'sha256' in row && row.scheduled && ' · Scheduled'}
                        {'source' in row && row.schedule && (
                          <span className="block">
                            {row.schedule.day} {row.schedule.time} UTC · Keep {row.schedule.keep}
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
                          {row.domain || 'Private'}
                        </td>
                        <td>
                          <div className="flex">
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
        {panel &&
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
  const instance = 'instance' in panel ? panel.instance : null
  const schedule = instance?.schedule
  const [day, setDay] = useState<string>(schedule?.day ?? 'daily')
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
        settings: day === 'off' ? null : { day, time: f.get('time'), keep: Number(f.get('keep')) },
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
        {(op === 'create' || op === 'restore') && (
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
                ? 'Permanently remove both containers, database, files, addons, configuration, schedule and Studio route. Existing backups are kept.'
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
            <p className="text-muted-foreground">Saving restarts Odoo and checks the login page.</p>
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
          {labels[op]}
        </Button>
      </fieldset>
    </form>
  )
}
