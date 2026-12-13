import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Archive, Database, Download, Plus, RefreshCw, Settings2, UserRoundCog, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'
import { pgRequest, type Database as Db } from './postgres'
import type { ManagedServer } from './types'

const field = 'mt-1 block h-8 w-full rounded-md border bg-background px-2 text-xs'
const labels = {
  create: 'New database',
  access: 'Manage access',
  settings: 'Database settings',
  backup: 'Backups',
  connect: 'Connect',
}
const controls = [
  ['connections', 'Maximum connections', 10, 500],
  ['buffers', 'Shared buffers (MiB)', 16, 4096],
  ['timeout', 'Statement timeout (ms, 0 disables)', 0, 3600000],
  ['slow', 'Slow query threshold (ms, −1 disables)', -1, 3600000],
] as const
function size(bytes: number) {
  return (bytes / 1048576).toFixed(2) + ' MiB'
}
export function PostgresPanel({ workspaceId, server }: { workspaceId: string; server: ManagedServer }) {
  const [panel, setPanel] = useState<{ kind: keyof typeof labels; id?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [user, setUser] = useState('')
  const [filter, setFilter] = useState('')
  const serverId = server.id
  const directory = useQuery({
    queryKey: ['postgres', workspaceId, serverId, server.updatedAt],
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
    queryFn: async () => {
      const result = await window.desktopManagedServers?.postgres(workspaceId, { serverId, op: 'list' })
      if (!result?.databases) throw new Error('PostgreSQL inventory unavailable.')
      return result.databases
    },
  })
  const db = directory.data?.find((r) => r.id === panel?.id)
  const current = db?.users.find((u) => u.username === user)
  function open(next: typeof panel) {
    setPanel(next)
    setUser('')
    setError('')
    setMessage('')
  }
  async function run(input: Record<string, unknown>) {
    if (busy) return
    setError('')
    setMessage('')
    const result = pgRequest.safeParse({ ...input, serverId })
    if (!result.success) {
      setError('Check ' + result.error.issues.map((i) => i.path.join('.')).join(', '))
      return
    }
    setBusy(true)
    try {
      if (!window.desktopManagedServers) throw new Error('Desktop bridge unavailable.')
      const reply = await window.desktopManagedServers.postgres(workspaceId, result.data)
      if (reply.canceled) {
        setMessage('Canceled.')
        return
      }
      if (['restore', 'create', 'settings', 'access', 'suspend'].includes(result.data.op)) open(null)
      setMessage('PostgreSQL operation completed.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Database operation failed.')
    } finally {
      await directory.refetch()
      setBusy(false)
    }
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const op = panel?.kind
    if (op === 'create') void run({ op, ...Object.fromEntries(f) })
    if (op === 'access')
      void run({
        op,
        id: db?.id,
        username: user || f.get('username'),
        access: f.get('access'),
        password: f.get('password') || undefined,
      })
    if (op === 'settings')
      void run({
        op,
        id: db?.id,
        settings: Object.fromEntries(controls.map(([k]) => [k, Number(f.get(k))])),
      })
  }
  const active = db?.state === 'running'
  const rows = directory.data?.filter((r) =>
    (r.name + ' ' + r.environment).includes(filter.toLowerCase()),
  )
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Database size={15} />
        <strong>PostgreSQL · {directory.data?.length ?? '—'}</strong>
        <input
          className="h-7 w-44 rounded-md border bg-background px-2"
          placeholder="Filter name or environment"
          aria-label="Filter databases"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <div className="flex-1" />
        <IconButton
          icon={RefreshCw}
          label="Refresh databases"
          disabled={busy || directory.isFetching}
          onClick={() => void directory.refetch()}
        />
        <Button size="sm" disabled={busy || !directory.data} onClick={() => open({ kind: 'create' })}>
          <Plus />
          New database
        </Button>
      </div>
      {(error || directory.error) && (
        <p role="alert" className="text-destructive">
          {error || directory.error?.message}
        </p>
      )}
      {(message || busy || directory.isFetching) && (
        <p role="status" className="rounded border bg-muted/40 p-2">
          {busy ? 'Working on server…' : directory.isFetching ? 'Refreshing databases…' : message}
        </p>
      )}
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-[1_1_420px] space-y-2">
          <div className="overflow-auto rounded-md border">
            <table className="w-full whitespace-nowrap text-left">
              <thead className="bg-muted">
                <tr>
                  {['Database', 'Environment', 'State', 'Port', 'Size', 'Sessions', 'Actions'].map(
                    (h) => (
                      <th key={h} className="px-2 py-1.5 font-medium">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {rows?.map((row) => (
                  <tr key={row.id} className="border-t hover:bg-muted/50">
                    <td className="p-2">
                      <button
                        className="font-medium hover:underline"
                        disabled={busy}
                        onClick={() => open({ kind: 'connect', id: row.id })}
                      >
                        {row.name}
                      </button>
                      <div className="text-muted-foreground">Postgres {row.version}</div>
                    </td>
                    <td className="p-2">{row.environment}</td>
                    <td className="p-2">{row.state}</td>
                    <td className="p-2">{row.port || '—'}</td>
                    <td className="p-2">{size(row.size)}</td>
                    <td className="p-2">{row.sessions}</td>
                    <td>
                      <div className="flex">
                        {(
                          [
                            ['connect', Database],
                            ['access', UserRoundCog],
                            ['settings', Settings2],
                            ['backup', Archive],
                          ] as const
                        ).map(([kind, icon]) => (
                          <IconButton
                            key={kind}
                            icon={icon}
                            label={labels[kind]}
                            disabled={busy || (kind !== 'backup' && row.state !== 'running')}
                            onClick={() => open({ kind, id: row.id })}
                          />
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows?.length === 0 && (
              <p className="p-4 text-muted-foreground">
                {filter ? 'No matches.' : 'Create an isolated database for development or production.'}
              </p>
            )}
          </div>
          <p className="text-muted-foreground">
            Each database has a private port, separate container and persistent volume. Connect through
            SSH. Keep independent off-site backups.
          </p>
        </div>
        {panel && (db || panel.kind === 'create') && (
          <form
            className="w-80 max-w-full rounded-md border p-3"
            key={panel.kind + panel.id + user}
            onSubmit={save}
          >
            <div className="mb-2 flex items-center justify-between font-semibold">
              {labels[panel.kind]}
              <IconButton
                icon={X}
                label="Close database panel"
                disabled={busy}
                onClick={() => open(null)}
              />
            </div>
            <fieldset disabled={busy} className="flex flex-col gap-3">
              {db && (
                <p className="text-muted-foreground">
                  {db.name} · {db.environment}
                </p>
              )}
              {panel.kind === 'create' && (
                <>
                  <label>
                    Database name
                    <input name="name" required pattern="[a-z][a-z0-9_]{1,30}" className={field} />
                  </label>
                  <label>
                    Environment
                    <select name="environment" className={field}>
                      <option value="development">Development</option>
                      <option value="production">Production</option>
                    </select>
                  </label>
                  <label>
                    PostgreSQL version
                    <select name="version" className={field}>
                      <option>16</option>
                      <option>17</option>
                    </select>
                  </label>
                  <p>
                    Single-node deployment. Production enables data checksums. Production requires
                    independent backups and monitoring. Use 2–31 lowercase letters, digits or underscores
                    starting with a letter.
                  </p>
                </>
              )}
              {panel.kind === 'connect' && db && <Connect db={db} server={server} />}
              {panel.kind === 'access' && db && (
                <>
                  <label>
                    Login
                    <select className={field} value={user} onChange={(e) => setUser(e.target.value)}>
                      <option value="">New login</option>
                      {db.users.map((u) => (
                        <option key={u.username} value={u.username}>
                          {u.username} · {u.access}
                          {u.enabled ? '' : ' · suspended'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Permissions
                    <select name="access" className={field} defaultValue={current?.access ?? 'reader'}>
                      <option value="reader">Read only</option>
                      <option value="writer">Read and write</option>
                      <option value="owner">Owner · schema changes</option>
                    </select>
                  </label>
                  {current?.enabled && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => run({ op: 'suspend', id: db.id, username: user })}
                    >
                      Suspend and disconnect
                    </Button>
                  )}
                  <p>
                    Saving enables this login and closes its existing sessions. Review object ownership
                    before reducing access.
                  </p>
                </>
              )}
              {(panel.kind === 'create' || panel.kind === 'access') && (
                <>
                  {!current && (
                    <label>
                      {panel.kind === 'create' ? 'Owner login' : 'Login name'}
                      <input
                        name="username"
                        required
                        pattern="[a-z][a-z0-9_]{1,30}"
                        className={field}
                        autoComplete="off"
                      />
                    </label>
                  )}
                  <label>
                    {current ? 'New password (optional)' : 'Password'}
                    <input
                      className={field}
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      required={!current}
                      minLength={16}
                      maxLength={128}
                    />
                  </label>
                  <p>16–128 printable ASCII characters without spaces. Save this password securely.</p>
                </>
              )}
              {panel.kind === 'settings' && db && (
                <>
                  {controls.map(([k, label, min, max]) => (
                    <label key={k}>
                      {label}
                      <input
                        className={field}
                        type="number"
                        name={k}
                        min={min}
                        max={max}
                        required
                        defaultValue={db.settings[k]}
                      />
                    </label>
                  ))}
                  <p>Saving restarts PostgreSQL and interrupts sessions. Size memory for this host.</p>
                </>
              )}
              {panel.kind === 'backup' && db ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!active}
                    onClick={() => run({ op: 'backup', id: db.id })}
                  >
                    Create database dump
                  </Button>
                  <p>
                    Custom format for pg_restore. Includes data and schema. Roles are managed separately.
                  </p>
                  <BackupManager key={JSON.stringify([db.id, db.schedule, db.r2])} db={db} run={run} />
                </>
              ) : (
                panel.kind !== 'connect' && (
                  <Button type="submit" size="sm">
                    {panel.kind === 'create'
                      ? 'Create database'
                      : panel.kind === 'access'
                        ? 'Enable and save access'
                        : 'Apply and restart'}
                  </Button>
                )
              )}
            </fieldset>
          </form>
        )}
      </div>
    </div>
  )
}

function Connect({ db, server }: { db: Db; server: ManagedServer }) {
  return (
    <>
      <p>Open a tunnel in a terminal and verify the SSH fingerprint. Keep the terminal open.</p>
      <code className="break-all rounded bg-muted p-2 select-all">
        ssh -N -L 127.0.0.1:15432:127.0.0.1:{db.port} -p {server.port} {server.username}@{server.host}
      </code>
      <p>
        Connect your client to 127.0.0.1 on port 15432 with database <strong>{db.name}</strong> and an
        enabled login.
      </p>
      <p>
        Enabled users ·{' '}
        {db.users
          .filter((u) => u.enabled)
          .map((u) => u.username)
          .join(', ') || 'None'}
      </p>
    </>
  )
}

function BackupManager({ db, run }: { db: Db; run: (data: Record<string, unknown>) => Promise<void> }) {
  const { id, schedule } = db
  const [selected, setSelected] = useState('')
  const [slots, setSlots] = useState(
    [schedule, ...(schedule?.additional ?? [])].map((s) => ({
      day: s?.day ?? 'daily',
      time: s?.time ?? '02:00',
    })),
  )
  const [keep, setKeep] = useState(schedule?.keep ?? 7)
  const send = (op: string, settings: unknown) => run({ id, op, settings })
  return (
    <>
      <details className="space-y-2 border-t pt-2">
        <summary className="cursor-pointer font-medium">
          Schedule · {schedule ? slots.length + ' times (UTC)' : 'Off'}
        </summary>
        {schedule?.last && (
          <p>
            Last run · {schedule.last.state} · {schedule.last.at}
          </p>
        )}
        {slots.map((s, i) => (
          <div className="flex gap-1" key={i}>
            <select
              aria-label="Day"
              className={field}
              value={s.day}
              onChange={(e) =>
                setSlots(
                  slots.map((v, j) => (i === j ? { ...v, day: e.target.value as typeof s.day } : v)),
                )
              }
            >
              {['daily', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
                <option key={day}>{day}</option>
              ))}
            </select>
            <input
              type="time"
              aria-label="UTC time"
              className={field}
              value={s.time}
              onChange={(e) =>
                setSlots(slots.map((v, j) => (i === j ? { ...v, time: e.target.value } : v)))
              }
            />
            <IconButton
              icon={X}
              label="Remove time"
              disabled={slots.length === 1}
              onClick={() => setSlots(slots.filter((_, j) => j !== i))}
            />
          </div>
        ))}
        <Button
          size="sm"
          variant="outline"
          type="button"
          disabled={slots.length >= 24}
          onClick={() => setSlots([...slots, { day: 'daily', time: '12:00' }])}
        >
          Add time
        </Button>
        <label className="block">
          Scheduled dumps to keep locally (1–90)
          <input
            className={field}
            type="number"
            min={1}
            max={90}
            value={keep}
            onChange={(e) => setKeep(Number(e.target.value))}
          />
        </label>
        <p>
          Requires systemd. Older scheduled dumps rotate after a successful run. Manual and R2 copies are
          retained.
        </p>
        <Button
          size="sm"
          type="button"
          onClick={() => send('schedule', { ...slots[0], additional: slots.slice(1), keep })}
        >
          Save schedule
        </Button>
        {schedule && (
          <Button size="sm" type="button" variant="outline" onClick={() => send('schedule', null)}>
            Disable
          </Button>
        )}
      </details>
      <details className="space-y-2 border-t pt-2">
        <summary className="cursor-pointer font-medium">Cloudflare R2 · {db.r2 ?? 'Off'}</summary>
        <p>
          Requires rclone and a private bucket. Future dumps contain sensitive data. Restrict this token
          to the bucket.
        </p>
        {['account', 'bucket', 'access', 'secret'].map((k, i) => (
          <label key={k} className="block">
            {['Account ID', 'Bucket', 'Access key ID', 'Secret access key'][i]}
            <input className={field} type={i >= 2 ? 'password' : 'text'} autoComplete="off" name={k} />
          </label>
        ))}
        <Button
          size="sm"
          type="button"
          onClick={(e) => {
            const form = e.currentTarget.form!
            const f = new FormData(form)
            void send(
              'storage',
              Object.fromEntries(['account', 'bucket', 'access', 'secret'].map((k) => [k, f.get(k)])),
            )
            form.reset()
          }}
        >
          Connect R2
        </Button>
        {db.r2 && (
          <Button type="button" variant="outline" size="sm" onClick={() => send('storage', null)}>
            Disconnect
          </Button>
        )}
      </details>
      {db.backups.map((b) => (
        <div key={b.id} className="space-y-1 border-t pt-2">
          <p>
            {new Date(b.created).toLocaleString()} · {size(b.size)}
          </p>
          <p>
            {b.scheduled ? 'Scheduled' : 'Manual'} {b.local !== false && ' · Local'}{' '}
            {b.r2 && ' · R2 ' + b.r2}
          </p>
          <div className="flex gap-1">
            {b.local !== false && (
              <IconButton
                icon={Download}
                label="Download dump"
                onClick={() => run({ op: 'download', id, backupId: b.id })}
              />
            )}
            {db.r2 && db.r2 !== b.r2 && b.local !== false && (
              <Button
                size="sm"
                variant="outline"
                type="button"
                onClick={() => run({ op: 'mirror', id, backupId: b.id })}
              >
                Copy to R2
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              type="button"
              onClick={() => setSelected(selected === b.id ? '' : b.id)}
            >
              Restore copy
            </Button>
          </div>
          {selected === b.id && (
            <>
              <p>
                Creates a separate development database. Use only trusted dumps. Roles and grants are
                excluded.
              </p>
              {['name', 'username', 'password'].map((k, i) => (
                <label key={k} className="block">
                  {['New database name', 'New owner login', 'New password (16+ characters)'][i]}
                  <input
                    className={field}
                    type={i === 2 ? 'password' : 'text'}
                    autoComplete="off"
                    name={k}
                  />
                </label>
              ))}
              <Button
                size="sm"
                type="button"
                onClick={(e) => {
                  const f = new FormData(e.currentTarget.form!)
                  void run({
                    id,
                    op: 'restore',
                    backupId: b.id,
                    name: f.get('name'),
                    username: f.get('username'),
                    password: f.get('password'),
                  })
                }}
              >
                Restore to new database
              </Button>
            </>
          )}
        </div>
      ))}
    </>
  )
}
