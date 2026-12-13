import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { Button } from '@/components/ui/button'

const actions = {
  sync: 'Enable automatic sync',
  stop: 'Turn off sync',
  export: 'Export encrypted file',
  import: 'Import encrypted file',
  publish: 'Save to account',
  restore: 'Restore from account',
}
export function ServerVault({
  busy,
  onTransfer,
}: {
  busy: boolean
  onTransfer: (action: keyof typeof actions, passphrase: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [action, setAction] = useState<keyof typeof actions>('export')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const writing = action === 'export' || action === 'publish' || action === 'sync'
  function reset() {
    setPassword('')
    setAgain('')
  }
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => {
          reset()
          setOpen(!open)
        }}
      >
        <KeyRound />
        Server transfer
      </Button>
      {open && (
        <form
          className="order-last basis-full space-y-2 rounded-md border p-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (
              !busy &&
              (action === 'stop' || password.length >= 16) &&
              (!writing || again === password)
            ) {
              onTransfer(action, password)
              reset()
            }
          }}
        >
          <p>
            Moving from a local API? Export here, sign into production, import the file and save to your
            account. On another device, sign in and restore from your account.
          </p>
          <p className="text-muted-foreground">
            Includes SSH keys, passwords and pinned fingerprints. Keep a separate vault passphrase. Lost
            passphrases cannot be recovered. Existing device entries are preserved. Odoo instances load
            from their servers.
          </p>
          <p>
            Automatic sync checks every minute while signed in. Unlock it on each device per session.
            Removals and conflicts require manual review.
          </p>
          <fieldset disabled={busy} className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Transfer action"
              className="h-8 rounded border bg-background px-2"
              value={action}
              onChange={(e) => {
                reset()
                setAction(e.target.value as keyof typeof actions)
              }}
            >
              {Object.entries(actions).map(([key, title]) => (
                <option key={key} value={key}>
                  {title}
                </option>
              ))}
            </select>
            {action !== 'stop' && (
              <input
                className="h-8 rounded border bg-background px-2"
                placeholder="Vault passphrase (16+)"
                aria-label="Vault passphrase"
                type="password"
                required
                minLength={16}
                maxLength={256}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            )}
            {writing && (
              <input
                className="h-8 rounded border bg-background px-2"
                placeholder="Repeat passphrase"
                aria-label="Repeat vault passphrase"
                type="password"
                autoComplete="new-password"
                required
                value={again}
                onChange={(e) => setAgain(e.target.value)}
              />
            )}
            <Button
              size="sm"
              type="submit"
              disabled={(action !== 'stop' && password.length < 16) || (writing && password !== again)}
            >
              {actions[action]}
            </Button>
          </fieldset>
        </form>
      )}
    </>
  )
}
