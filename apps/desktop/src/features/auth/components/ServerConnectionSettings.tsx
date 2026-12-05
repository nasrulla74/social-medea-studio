import { useEffect, useState } from 'react'
import {
  Server,
  RefreshCw,
  Save,
  LoaderCircle,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface Props {
  readOnly?: boolean
  onSaved?: () => void
}

export function ServerConnectionSettings({
  readOnly = false,
  onSaved,
}: Props) {
  const [url, setURL] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    window.desktopServer?.getURL()
      .then(setURL)
      .catch(() => {
        setMessage('Configure the API server.')
      })
  }, [])

  async function testConnection() {
    if (!window.desktopServer || busy) return

    setBusy(true)
    setMessage('')

    try {
      const result =
        await window.desktopServer.testConnection(url)

      setMessage(
        result.connected
          ? `Connected · API ${result.version} · ${result.latencyMs} ms`
          : result.message
      )
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Connection failed.'
      )
    } finally {
      setBusy(false)
    }
  }

  async function saveConnection() {
    if (!window.desktopServer || busy || readOnly) return

    setBusy(true)
    setMessage('')

    try {
      const saved = await window.desktopServer.saveURL(url)

      setURL(saved)
      setMessage('Server connection saved.')
      onSaved?.()
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to save the connection.'
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-3 rounded-md border bg-card p-3">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Server size={16} strokeWidth={1.7} />
        Server connection
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium">
          API server URL
        </label>

        <Input
          aria-label="API server URL"
          value={url}
          onChange={event => setURL(event.target.value)}
          placeholder="https://api.example.com/api/v1"
          disabled={busy || readOnly}
          maxLength={2048}
        />

        <p className="text-[11px] text-muted-foreground">
          {readOnly
            ? 'Sign out to change the server connection.'
            : 'HTTPS is required for remote servers.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy || !url.trim()}
          onClick={() => void testConnection()}
        >
          {busy
            ? <LoaderCircle size={14} className="animate-spin" />
            : <RefreshCw size={14} />}
          Test connection
        </Button>

        {!readOnly && (
          <Button
            type="button"
            size="sm"
            disabled={busy || !url.trim()}
            onClick={() => void saveConnection()}
          >
            <Save size={14} />
            Save
          </Button>
        )}
      </div>

      {message && (
        <p
          role="status"
          className="break-words text-xs text-muted-foreground"
        >
          {message}
        </p>
      )}
    </section>
  )
}
