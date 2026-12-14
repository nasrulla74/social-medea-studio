import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { request } from '@/features/ai/request'
export type StorageInfo = { account: string; bucket: string }
export function Storage({
  workspace,
  storage,
  close,
}: {
  workspace: string
  storage: StorageInfo | null
  close: (message?: string) => void
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function run(values?: FormData) {
    setBusy(true)
    setError('')
    try {
      await request(
        workspace,
        'POST',
        values ? '/media/configure' : '/media/test',
        values
          ? {
              account: values.get('account'),
              bucket: values.get('bucket'),
              keys: { accessKeyId: values.get('access'), secretAccessKey: values.get('secret') },
            }
          : {},
      )
      close(values ? 'R2 verified and saved.' : 'R2 read and write test passed.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check R2 credentials.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) close()
      }}
    >
      <DialogContent showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>Cloudflare R2</DialogTitle>
          <DialogDescription>
            Use a dedicated private bucket with an Object Read &amp; Write token. Testing writes a small
            connection-check object. The bucket and account are pinned after setup.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void run(new FormData(e.currentTarget))
          }}
        >
          <fieldset disabled={busy} className="space-y-3 text-xs">
            {(['account', 'bucket', 'access', 'secret'] as const).map((key, i) => (
              <label className="block" key={key}>
                {['Account ID', 'Bucket name', 'Access key ID', 'Secret access key'][i]}
                <input
                  name={key}
                  type={i >= 2 ? 'password' : 'text'}
                  required
                  autoComplete="off"
                  readOnly={i < 2 && !!storage}
                  defaultValue={key === 'account' || key === 'bucket' ? storage?.[key] : ''}
                  className="mt-1 block w-full rounded border bg-background p-2"
                />
              </label>
            ))}
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              {storage && (
                <Button variant="outline" type="button" onClick={() => void run()}>
                  Test saved keys
                </Button>
              )}
              <Button type="submit">
                {busy ? 'Checking…' : storage ? 'Verify and rotate keys' : 'Verify and save'}
              </Button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  )
}
