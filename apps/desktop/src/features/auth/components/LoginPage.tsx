import { ServerConnectionSettings } from './ServerConnectionSettings'
import { Settings } from 'lucide-react'

import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'

import {
  Layers,
  Eye,
  EyeOff,
  ShieldCheck,
  LoaderCircle,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import type {
  DesktopLoginRequest,
} from '@social-medea/shared-types'

interface LoginPageProps {
  onLogin: (request: DesktopLoginRequest) => Promise<void>
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const [showServerSettings, setShowServerSettings] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberDevice, setRememberDevice] = useState(false)
  const [canRemember, setCanRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    window.desktopAuth?.canRememberDevice()
      .then(setCanRemember)
      .catch(() => setCanRemember(false))
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (busy) return

    setBusy(true)
    setError('')

    try {
      await onLogin({
        email: email.trim(),
        password,
        rememberDevice: canRemember && rememberDevice,
      })

      setPassword('')
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              ''
            )
          : 'Unable to sign in.'
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-[340px]">
        <div className="mb-7 flex flex-col items-center gap-2">
          <div className="flex size-12 items-center justify-center rounded-xl border bg-muted">
            <Layers size={25} strokeWidth={1.6} />
          </div>

          <h1 className="text-xl font-semibold tracking-tight">
            Social Medea
          </h1>

          <p className="text-xs text-muted-foreground">
            Sign in to your workspace
          </p>
        </div>

        {showServerSettings && (
          <div className="mb-4">
            <ServerConnectionSettings
              onSaved={() => {
                setShowServerSettings(false)
                setPassword('')
                setError('')
              }}
            />
          </div>
        )}

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="text-xs font-medium">
              Email address
            </label>

            <Input
              id="login-email"
              type="email"
              autoComplete="username"
              placeholder="Enter your email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              maxLength={254}
              required
              disabled={busy}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="text-xs font-medium">
              Password
            </label>

            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                className="pr-10"
                maxLength={256}
                required
                disabled={busy}
              />

              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(value => !value)}
                className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground"
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={rememberDevice}
              disabled={!canRemember || busy}
              onChange={event => setRememberDevice(event.target.checked)}
              className="accent-primary"
            />
            Remember this device
          </label>

          {!canRemember && (
            <p className="text-[11px] text-muted-foreground">
              Secure persistent storage is unavailable.
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 p-3 text-xs text-destructive"
            >
              {error}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={busy || showServerSettings}>
            {busy && <LoaderCircle className="size-4 animate-spin" />}
            {busy ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        <div className="mt-4 flex justify-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => {
              setPassword('')
              setShowServerSettings(value => !value)
            }}
          >
            <Settings size={14} />
            Server settings
          </Button>
        </div>

        <div className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
          <ShieldCheck size={13} />
          Secure workspace access
        </div>
      </div>
    </main>
  )
}
