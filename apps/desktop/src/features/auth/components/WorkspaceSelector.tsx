import {
  Building2,
  ChevronRight,
  Layers,
} from 'lucide-react'

import { Button } from '@/components/ui/button'

import type {
  AuthWorkspace,
  AuthUser,
} from '@social-medea/shared-types'

interface WorkspaceSelectorProps {
  user: AuthUser
  onSelect: (workspace: AuthWorkspace) => void
  onLogout: () => void
}

export function WorkspaceSelector({
  user,
  onSelect,
  onLogout,
}: WorkspaceSelectorProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-[420px] space-y-5">
        <div className="space-y-2">
          <Layers size={26} strokeWidth={1.6} />

          <h1 className="text-xl font-semibold">
            Select workspace
          </h1>

          <p className="text-xs text-muted-foreground">
            Signed in as {user.email}
          </p>
        </div>

        {user.workspaces.length === 0 && (
          <div className="rounded-md border p-4 text-sm">
            No active workspaces are assigned to your account.
            Contact your administrator.
          </div>
        )}

        <div className="space-y-2">
          {user.workspaces.map(workspace => (
            <button
              key={workspace.id}
              type="button"
              onClick={() => onSelect(workspace)}
              className="flex w-full items-center gap-3 rounded-md border bg-card p-3 text-left hover:bg-muted"
            >
              <div className="flex size-10 items-center justify-center rounded-md bg-muted">
                <Building2 size={19} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">
                  {workspace.name}
                </div>

                <div className="text-xs capitalize text-muted-foreground">
                  {workspace.role} · {workspace.currencyCode}
                </div>
              </div>

              <ChevronRight size={16} />
            </button>
          ))}
        </div>

        <Button
          variant="outline"
          className="w-full"
          onClick={onLogout}
        >
          Sign out
        </Button>
      </div>
    </main>
  )
}
