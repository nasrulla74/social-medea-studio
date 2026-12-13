import { useState } from 'react'
import type { Profile } from '@social-medea/shared-types'
import { Pencil, Plus, BookOpen } from 'lucide-react'
import { useAuth } from '@/features/auth/context/auth-context'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'
import { Pick } from './Fields'
import { field, pair, stack, link, request, useDirectory, useOptions, failure } from './api'
export function OdooSettings() {
  const auth = useAuth()
  return auth && ['admin', 'owner'].includes(auth.workspace.role) ? (
    <Connections key={auth.workspace.id} workspace={auth.workspace.id} />
  ) : null
}
function Connections({ workspace }: { workspace: string }) {
  const query = useDirectory(workspace)
  const [edit, setEdit] = useState<string>()
  const [mapping, setMapping] = useState('')
  const [company, setCompany] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const profiles = query.data?.profiles ?? []
  const current = profiles.find((r) => r.id === edit)
  const linked =
    current &&
    (current.mappings.length > 0 ||
      query.data?.workflows.some((w) => w.config.connectionId === current.id))
  const profile = profiles.find((r) => r.id === mapping)
  const { companies, cat, error, loading } = useOptions(workspace, profile, company)
  function open(id?: string, map = false) {
    setCompany(0)
    setEdit(map ? undefined : id)
    setMapping(map && id ? id : '')
    setNotice('')
  }
  async function save(data: Record<string, unknown>) {
    setBusy(true)
    setNotice('')
    try {
      const result = await request<{ id?: string }>(workspace, data)
      await query.refetch()
      if (result.id) open(result.id, true)
      setNotice(
        result.id
          ? 'Connected. Choose a company to map accounts.'
          : 'Account defaults saved for new workflows.',
      )
    } catch (e) {
      setNotice(failure(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <fieldset disabled={busy} className={stack + ' max-w-[760px] rounded-md bg-card border p-3'}>
      <div className="flex items-center justify-between">
        <h2 className="font-medium text-sm">Odoo connections</h2>
        <Button size="sm" onClick={() => open('new')}>
          <Plus />
          Add connection
        </Button>
      </div>
      <p className="text-muted-foreground">
        Connect an Odoo database for accounting workflows. API keys are encrypted on the server.
      </p>
      {query.error && <p role="alert">{query.error.message}</p>}
      {profiles.map((row) => (
        <div key={row.id} className="flex items-center border-t pt-2">
          <div className="flex-1">
            <b>{row.name}</b>
            <p className="text-muted-foreground break-all">
              {row.origin} · {row.database} · {row.login} · {row.mappings.length} mapped
            </p>
          </div>
          <IconButton icon={Pencil} label="Edit connection" onClick={() => open(row.id)} />
          <Button size="sm" variant="outline" onClick={() => open(row.id, true)}>
            <BookOpen />
            Accounts
          </Button>
        </div>
      ))}
      {edit && (
        <form
          key={edit}
          className={stack}
          onSubmit={(e) => {
            e.preventDefault()
            const f = Object.fromEntries(new FormData(e.currentTarget))
            if (!f.secret) delete f.secret
            void save({
              op: 'profile',
              ...f,
              ...(current ? { id: current.id, revision: current.revision } : {}),
            })
          }}
        >
          <div className={pair}>
            {(['name', 'origin', 'database', 'login'] as const).map((k) => (
              <label key={k}>
                {
                  {
                    name: 'Connection name',
                    origin: 'HTTPS address',
                    database: 'Database name',
                    login: 'Odoo login',
                  }[k]
                }
                <input
                  required
                  maxLength={160}
                  name={k}
                  className={field}
                  defaultValue={current?.[k]}
                  readOnly={!!linked && (k === 'origin' || k === 'database')}
                  placeholder={k === 'origin' ? 'https://erp.example.com' : ''}
                />
              </label>
            ))}
          </div>
          {linked && (
            <p>
              Mapped connections keep their address and database. Create a new connection to switch
              databases.
            </p>
          )}
          {current && <p>Re-enter the key when changing login or destination.</p>}
          <label>
            API key or password {current && '· leave blank to keep'}
            <input
              className={field}
              required={!current}
              name="secret"
              type="password"
              autoComplete="new-password"
            />
          </label>
          <div className="flex gap-2">
            <Button type="submit" size="sm">
              Test and save
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => open()}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {profile && (
        <>
          <Pick
            label={'Company · ' + profile.name}
            items={companies}
            required
            value={company}
            onChange={(id) => {
              setCompany(id)
              setNotice('')
            }}
          />
          {loading && <p>Connecting to Odoo…</p>}
          {error && <p role="alert">{error}</p>}
          {cat && (
            <Mapping
              key={profile.revision + '-' + company}
              profile={profile}
              company={company}
              cat={cat}
              save={save}
            />
          )}
          <button className="self-end hover:underline" onClick={() => open()}>
            Close mapping
          </button>
        </>
      )}
      {(notice || busy) && (
        <p role="status" className="rounded border p-2">
          {busy ? 'Validating with Odoo…' : notice}
        </p>
      )}
    </fieldset>
  )
}
function Mapping({
  profile,
  company,
  cat,
  save,
}: {
  profile: Profile
  company: number
  cat: import('@social-medea/shared-types').Catalogue
  save: (v: Record<string, unknown>) => void
}) {
  const old = profile.mappings.find((m) => m.company === company)
  const [income, setIncome] = useState(old?.income ?? 0),
    [expense, setExpense] = useState(old?.expense ?? 0)
  return (
    <>
      <div className={pair}>
        <Pick label="Invoice income account" items={cat.income} value={income} onChange={setIncome} />
        <Pick label="Bill expense account" items={cat.expense} value={expense} onChange={setExpense} />
      </div>
      <Button
        size="sm"
        onClick={() =>
          save({
            op: 'map',
            ...link(profile),
            company,
            income: income || null,
            expense: expense || null,
          })
        }
      >
        Save account defaults
      </Button>
    </>
  )
}
