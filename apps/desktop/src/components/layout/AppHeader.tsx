import { useQuery } from '@tanstack/react-query'
import { request } from '@/features/ai/request'
import { useAuth } from '@/features/auth/context/auth-context'

import {
  Bell,
  ChevronRight,
  LogOut,
  Layers,
  Moon,
  Sun,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { IconButton } from '@/components/common/IconButton'

interface AppHeaderProps {
  onTeam?: () => void
  activePage: string
  resolvedTheme: 'light' | 'dark'
  onToggleTheme: () => void
}

export function AppHeader({
  onTeam,
  activePage,
  resolvedTheme,
  onToggleTheme,
}: AppHeaderProps) {
  const auth = useAuth()
  const unread = useQuery({
    queryKey: ['team', auth?.workspace.id, auth?.user.id, 'count'],
    enabled: !!auth && !!onTeam && !!window.desktopBusiness,
    queryFn: () => auth ? request<number>(auth.workspace.id, 'POST', '/team/count', {}) : Promise.resolve(0),
    refetchInterval: 60000,
    retry: false,
    gcTime: 0,
  })
  const isDark = resolvedTheme === 'dark'

  return (
    <header className="studio-header">
      <div className="studio-breadcrumb">
        <Layers size={15} strokeWidth={1.7} />
        {auth && auth.user.workspaces.length > 1 ? (
          <select
            aria-label="Active workspace"
            title="Switch workspace"
            value={auth.workspace.id}
            onChange={event => {
              void auth.selectWorkspace(event.target.value)
            }}
            className="max-w-[220px] rounded border bg-background px-2 py-1 text-xs"
          >
            {auth.user.workspaces.map(workspace => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.name}
              </option>
            ))}
          </select>
        ) : (
          <span>{auth?.workspace.name ?? 'Workspace'}</span>
        )}
        <ChevronRight size={13} strokeWidth={1.7} />
        <span className="studio-breadcrumb-active">
          {activePage}
        </span>
      </div>

      <div className="studio-header-actions">
        {auth && onTeam && (
          <button className="flex items-center gap-1 rounded px-2 py-1 hover:bg-muted"
            title="Team notifications" aria-label={'Team notifications · ' + (unread.data ?? '—')} onClick={onTeam}>
            <Bell size={15} />
            {!!unread.data && <Badge variant="secondary">{unread.data}</Badge>}
          </button>
        )}
        <Badge
          variant="secondary"
          className="rounded-sm px-2 py-0.5 text-[10px] font-normal"
        >
          {auth ? auth.workspace.role : 'Development'}
        </Badge>

        <IconButton
          icon={isDark ? Sun : Moon}
          label={
            isDark
              ? 'Switch to light mode'
              : 'Switch to dark mode'
          }
          onClick={onToggleTheme}
        />

        <div className="studio-header-divider" />

        <div
          className="studio-header-avatar"
          title={auth?.user.name ?? 'Agency Administrator'}
        >
          {auth?.user.name.charAt(0).toUpperCase() || 'A'}
        </div>
        {auth && (
          <IconButton
            icon={LogOut}
            label="Sign out"
            onClick={() => void auth.logout()}
          />
        )}
      </div>
    </header>
  )
}
