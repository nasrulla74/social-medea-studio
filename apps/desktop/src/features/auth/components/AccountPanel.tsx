import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { useAuth, type AuthContextValue } from '../context/auth-context'
import { directory, sessionList, role, generated, management, operation } from '../account'

type Action = z.infer<typeof operation> | z.infer<typeof management>
const field = 'rounded-md border bg-background px-2 py-1.5 text-xs min-w-0'
const row = 'flex flex-wrap items-center gap-2'
function fields(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
}
function Roles({ value = 'viewer' }: { value?: string }) {
  return (
    <select className={field} name="role" aria-label="Workspace role" defaultValue={value}>
      {role.options.map((r) => (
        <option key={r}>{r}</option>
      ))}
    </select>
  )
}
export function AccountPanel() {
  const auth = useAuth()
  return auth && window.desktopAuth?.account ? (
    <Controls key={auth.user.id + auth.workspace.id} auth={auth} />
  ) : null
}
async function account(body: Action) {
  if (!window.desktopAuth?.account) throw Error('Desktop unavailable.')
  return window.desktopAuth.account(body)
}
function Controls({ auth: { workspace: w, user } }: { auth: AuthContextValue }) {
  const owner = w.role === 'owner'
  const admin = owner || w.role === 'admin'
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [secret, setSecret] = useState('')
  const [create, setCreate] = useState(false)
  async function manage(body?: Action) {
    const res = await window.desktopBusiness?.request({
      workspaceId: w.id,
      path: '/workspace-admin',
      method: body ? 'POST' : 'GET',
      body,
    })
    if (!res || res.status >= 300)
      throw Error(
        res?.status === 409
          ? 'This email or workspace slug is already in use.'
          : 'Check permissions and workspace details.',
      )
    return z.object({ success: z.literal(true), data: z.unknown() }).parse(res.body).data
  }
  const sessions = useQuery({
    queryKey: ['sessions', user.id],
    gcTime: 0,
    retry: false,
    queryFn: async () => sessionList.parse(await account({ op: 'sessions' })).sessions,
  })
  const team = useQuery({
    queryKey: ['workspace-admin', w.id, user.id],
    gcTime: 0,
    retry: false,
    enabled: admin,
    queryFn: async () => directory.parse(await manage()),
  })
  async function run(body: Action, form?: HTMLFormElement) {
    if (busy) return
    setBusy(true)
    setSecret('')
    setMessage('')
    try {
      const personal = operation.safeParse(body)
      const result = personal.success
        ? await account(personal.data)
        : await manage(management.parse(body))
      if (body.op === 'invite' || body.op === 'recovery') {
        setSecret(generated.parse(result).code)
        setMessage(
          body.op === 'invite'
            ? 'Share this one-time invitation privately with ' + body.email + '. Valid for 48 hours.'
            : 'Store this recovery code offline. Your previous code is invalid.',
        )
      } else
        setMessage(
          body.op === 'create' || body.op === 'edit'
            ? 'Saved. Sign in again to refresh your workspaces.'
            : body.op === 'password'
              ? 'Password changed. Generate a new recovery code.'
              : 'Saved.',
        )
      form?.reset()
      if (personal.success) await sessions.refetch()
      else await team.refetch()
    } catch (e) {
      setMessage(
        e instanceof z.ZodError
          ? 'Check the email, name, time zone and codes.'
          : e instanceof Error
            ? e.message
            : 'Request failed.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <fieldset disabled={busy} className="max-w-[760px] space-y-4 rounded-md border bg-card p-3 text-xs">
      <h2 className="text-sm font-medium">Account security · {user.email}</h2>
      <p>
        Changing your password signs out other devices and clears your recovery code. Generate a new code
        before you need it.
      </p>
      <form
        className={row}
        onSubmit={(e) => {
          const { current, password, confirm } = fields(e)
          if (password !== confirm) {
            setMessage('Passwords must match.')
            return
          }
          void run({ op: 'password', current, password }, e.currentTarget)
        }}
      >
        {['current', 'password', 'confirm'].map((key, i) => (
          <input
            className={field}
            required
            key={key}
            name={key}
            type="password"
            minLength={i ? 16 : 1}
            maxLength={256}
            autoComplete={i ? 'new-password' : 'current-password'}
            placeholder={['Current password', 'New password (16+)', 'Confirm new password'][i]}
          />
        ))}
        <Button size="sm" type="submit">
          Change password
        </Button>
      </form>
      <form
        className={row}
        onSubmit={(e) => void run({ op: 'recovery', current: fields(e).current }, e.currentTarget)}
      >
        <input
          className={field}
          type="password"
          name="current"
          required
          placeholder="Current password"
          autoComplete="current-password"
        />
        <Button variant="outline" size="sm" type="submit">
          Generate replacement recovery code
        </Button>
      </form>
      {message && (
        <div role="status" className="space-y-2 rounded border bg-muted p-2">
          {message}
          {secret && (
            <div className={row}>
              <code className="select-all break-all">{secret}</code>
              <Button
                size="sm"
                onClick={() => {
                  setSecret('')
                  setMessage('')
                }}
              >
                Hide code
              </Button>
            </div>
          )}
        </div>
      )}
      <div className={row}>
        <h3 className="mr-auto font-medium">Active sessions</h3>
        <Button variant="outline" size="sm" onClick={() => sessions.refetch()}>
          Refresh
        </Button>
        <Button size="sm" variant="outline" onClick={() => run({ op: 'revoke', id: null })}>
          Sign out other devices
        </Button>
      </div>
      {(sessions.isError || team.isError) && (
        <p role="alert">Account settings unavailable. Check the API version and your access.</p>
      )}
      {sessions.data?.map((s) => (
        <div className={row} key={s.id}>
          <span className="mr-auto">
            {s.deviceName || 'Unknown device'} · Last used{' '}
            {new Date(s.lastUsedAt ?? s.createdAt).toLocaleString()}
          </span>
          {s.current ? (
            'This device'
          ) : (
            <Button size="sm" variant="outline" onClick={() => run({ op: 'revoke', id: s.id })}>
              Sign out
            </Button>
          )}
        </div>
      ))}
      {admin && (
        <>
          <h3 className="border-t pt-3 font-medium">Workspace · {w.name}</h3>
          {owner && (
            <>
              <form
                className={row}
                key={String(create)}
                onSubmit={(e) => {
                  const { name, timezone, currencyCode, languageCode, slug } = fields(e)
                  void run({
                    name,
                    timezone,
                    currencyCode,
                    languageCode,
                    ...(create ? { op: 'create' as const, slug } : { op: 'edit' as const }),
                  })
                }}
              >
                {(['name', 'timezone', 'currencyCode', 'languageCode', 'slug'] as const)
                  .filter((k) => k !== 'slug' || create)
                  .map((k) => (
                    <label className="grid gap-1" key={k}>
                      {
                        {
                          name: 'Workspace name',
                          timezone: 'Time zone',
                          currencyCode: 'Currency',
                          languageCode: 'Language',
                          slug: 'Unique slug',
                        }[k]
                      }
                      <input
                        className={field}
                        name={k}
                        required
                        size={k.endsWith('Code') ? 6 : 18}
                        defaultValue={create && ['name', 'slug'].includes(k) ? '' : w[k]}
                      />
                    </label>
                  ))}
                <Button size="sm" type="submit">
                  {create ? 'Create workspace' : 'Save changes'}
                </Button>
                <Button size="sm" type="button" variant="outline" onClick={() => setCreate(!create)}>
                  {create ? 'Cancel' : 'New workspace'}
                </Button>
              </form>
              <form
                className={row}
                onSubmit={(e) => {
                  const data = fields(e)
                  void run(
                    { op: 'invite', email: data.email, role: role.parse(data.role) },
                    e.currentTarget,
                  )
                }}
              >
                <input
                  className={field}
                  name="email"
                  type="email"
                  required
                  placeholder="Invitation email"
                />
                <Roles />
                <Button size="sm" type="submit">
                  Create invitation code
                </Button>
              </form>
            </>
          )}
          {team.data?.invites.map((i) => (
            <div className={row} key={i.id}>
              Pending · {i.email} · {i.role} · expires {new Date(i.expiresAt).toLocaleString()}
              {owner && (
                <Button variant="outline" size="sm" onClick={() => run({ op: 'cancel', id: i.id })}>
                  Cancel invitation
                </Button>
              )}
            </div>
          ))}
          {team.data?.members.map((m) => (
            <form
              key={m.user.id + m.role + m.isActive}
              className={row}
              onSubmit={(e) => {
                const data = fields(e)
                void run({
                  op: 'member',
                  id: m.user.id,
                  active: !!data.active,
                  role: role.parse(data.role),
                })
              }}
            >
              <span className="mr-auto">
                {m.user.name} · {m.user.email}
              </span>
              {owner && m.role !== 'owner' ? (
                <>
                  <Roles value={m.role} />
                  <label>
                    <input type="checkbox" name="active" defaultChecked={m.isActive} /> Active
                  </label>
                  <Button variant="outline" size="sm" type="submit">
                    Save member
                  </Button>
                </>
              ) : (
                m.role + (m.isActive ? '' : ' · inactive')
              )}
            </form>
          ))}
        </>
      )}
    </fieldset>
  )
}
