import { ServerConnectionSettings } from './ServerConnectionSettings'

import { useTheme } from '@/hooks/useTheme'
import { Fragment, useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { LoaderCircle } from 'lucide-react'
import {
  QueryClientProvider,
  useQueryClient,
} from '@tanstack/react-query'
import { createQueryClient } from '@/lib/query/query-client'

import { Button } from '@/components/ui/button'
import { CLIENT_DATA_MODE } from '@/config/api'

import type {
  DesktopSession,
  DesktopLoginRequest,
  AuthWorkspace,
} from '@social-medea/shared-types'

import { AuthContext } from '../context/auth-context'
import { setActiveWorkspaceId } from '../context/active-workspace'

import { LoginPage } from './LoginPage'
import { WorkspaceSelector } from './WorkspaceSelector'

export function AuthGate({ children }: { children: ReactNode }) {
  if (CLIENT_DATA_MODE === 'mock') {
    return <>{children}</>
  }

  return <AuthenticatedGate>{children}</AuthenticatedGate>
}

function AuthenticatedGate({ children }: { children: ReactNode }) {
  useTheme()
  const queryClient = useQueryClient()
  const [workspaceQueryClient, setWorkspaceQueryClient] =
    useState(createQueryClient)

  const [session, setSession] = useState<DesktopSession | null>(null)
  const [workspace, setWorkspace] = useState<AuthWorkspace | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let active = true

    async function initialize() {
      try {
        if (!window.desktopAuth) {
          throw new Error('Desktop authentication bridge is unavailable.')
        }

        const restored = await window.desktopAuth.restore()

        if (!active) return

        setSession(restored)

        if (restored?.user.workspaces.length === 1) {
          const selected = restored.user.workspaces[0]
          setActiveWorkspaceId(selected.id)
          setWorkspace(selected)
        }
      } catch {
        if (active) {
          setError('Unable to restore the session. Check the API connection.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void initialize()

    return () => {
      active = false
    }
  }, [revision])

  useEffect(() => {
    function expireSession() {
      workspaceQueryClient.clear()
      setWorkspaceQueryClient(createQueryClient())
      setActiveWorkspaceId(null)
      queryClient.clear()
      setWorkspace(null)
      setSession(null)
      setNotice('Your session has expired. Please sign in again.')
    }

    window.addEventListener('auth:expired', expireSession)

    return () => {
      window.removeEventListener('auth:expired', expireSession)
    }
  }, [queryClient, workspaceQueryClient])

  async function login(request: DesktopLoginRequest) {
    if (!window.desktopAuth) {
      throw new Error('Desktop authentication bridge is unavailable.')
    }

    const result = await window.desktopAuth.login(request)

    queryClient.clear()
    setWorkspaceQueryClient(createQueryClient())
    setNotice('')
    setSession(result)

    if (result.user.workspaces.length === 1) {
      const selected = result.user.workspaces[0]
      setActiveWorkspaceId(selected.id)
      setWorkspace(selected)
    }
  }

  async function selectWorkspace(id: string) {
    const selected = session?.user.workspaces.find(item => item.id === id)

    if (!selected) return

    setActiveWorkspaceId(null)
    setLoading(true)

    await workspaceQueryClient.cancelQueries()
    workspaceQueryClient.clear()
    queryClient.clear()

    try {
      if (!window.desktopAuth) {
        throw new Error('Authentication bridge unavailable.')
      }

      await window.desktopAuth.selectWorkspace(selected.id)

      setWorkspaceQueryClient(createQueryClient())
      setActiveWorkspaceId(selected.id)
      setWorkspace(selected)
    } catch {
      setWorkspace(null)
      setError('Unable to switch workspace. Please sign in again.')
    } finally {
      setLoading(false)
    }
  }

  async function logout() {
    setActiveWorkspaceId(null)
    setLoading(true)
    workspaceQueryClient.clear()

    try {
      await queryClient.cancelQueries()

      const result = await window.desktopAuth?.logout()

      setError('')
      setNotice(
        result?.serverRevoked
          ? ''
          : 'Signed out locally. Server revocation could not be confirmed.'
      )
    } catch {
      setNotice('Sign-out could not be confirmed. Restart the application.')
      setError('Unable to complete secure sign-out.')
    } finally {
      setActiveWorkspaceId(null)
      queryClient.clear()
      setWorkspace(null)
      setSession(null)
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" />
        Connecting to workspace...
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <p className="text-sm text-muted-foreground">{error}</p>

        <Button
          variant="outline"
          onClick={() => {
            setError('')
            setLoading(true)
            setRevision(value => value + 1)
          }}
        >
          Retry
        </Button>

        <div className="w-full max-w-[420px]">
          <ServerConnectionSettings
            onSaved={() => {
              setError('')
              setLoading(true)
              setRevision(value => value + 1)
            }}
          />
        </div>

        <Button variant="ghost" onClick={() => void logout()}>
          Clear session
        </Button>
      </div>
    )
  }

  if (!session) {
    return (
      <>
        {notice && (
          <div role="status" className="fixed inset-x-0 top-0 z-50 border-b bg-muted p-3 text-center text-xs">
            {notice}
          </div>
        )}

        <LoginPage onLogin={login} />
      </>
    )
  }

  if (!workspace) {
    return (
      <WorkspaceSelector
        user={session.user}
        onSelect={selected => void selectWorkspace(selected.id)}
        onLogout={() => void logout()}
      />
    )
  }

  return (
    <AuthContext.Provider
      value={{
        user: session.user,
        workspace,
        persistent: session.persistent,
        selectWorkspace,
        logout,
      }}
    >
      <QueryClientProvider client={workspaceQueryClient}>
        <Fragment key={workspace.id}>
          {children}
        </Fragment>
      </QueryClientProvider>
    </AuthContext.Provider>
  )
}
