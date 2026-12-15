import { useAuth } from '@/features/auth/context/auth-context'

import {
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'

import { IconButton } from '@/components/common/IconButton'

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

import { useSidebarPreference } from '@/hooks/useSidebarPreference'
import { APP_DISPLAY_NAME } from '@/config/branding'
import { navigationItems } from '@/config/navigation'
import type { NavigationId } from '@/config/navigation'

interface AppSidebarProps {
  activePage: NavigationId
  onNavigate: (page: NavigationId) => void
}

export function AppSidebar({
  activePage,
  onNavigate,
}: AppSidebarProps) {
  const auth = useAuth()

  const {
    collapsed,
    toggleCollapsed,
  } = useSidebarPreference()

  return (
    <aside
      className={`studio-sidebar ${
        collapsed ? 'is-collapsed' : ''
      }`}
    >
      <div className="studio-sidebar-header">
        {!collapsed && (
          <span className="studio-sidebar-brand">
            {APP_DISPLAY_NAME}
          </span>
        )}

        <IconButton
          icon={collapsed ? PanelLeftOpen : PanelLeftClose}
          label={
            collapsed
              ? 'Expand sidebar'
              : 'Collapse sidebar'
          }
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          aria-controls="studio-main-navigation"
          className="text-zinc-300 hover:bg-white/10 hover:text-white"
        />
      </div>

      <nav
        id="studio-main-navigation"
        className="studio-sidebar-nav"
        aria-label="Main navigation"
      >
        {navigationItems.map((item) => {
          if (['servers', 'billing', 'workflows', 'social-connections'].includes(item.id)
            && !['owner', 'admin'].includes(auth?.workspace.role ?? '')) return null
          const Icon = item.icon
          const selected = activePage === item.id

          return (
            <Tooltip
              key={`${item.id}-${collapsed}`}
              disabled={!collapsed}
            >
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    aria-label={item.label}
                    aria-current={
                      selected ? 'page' : undefined
                    }
                    className={`studio-nav-button ${
                      selected ? 'is-active' : ''
                    }`}
                    onClick={() => onNavigate(item.id)}
                  />
                }
              >
                <Icon size={18} strokeWidth={1.7} aria-hidden="true" />

                {!collapsed && (
                  <span>{item.label}</span>
                )}
              </TooltipTrigger>

              <TooltipContent
                side="right"
                sideOffset={8}
              >
                {item.label}
              </TooltipContent>
            </Tooltip>
          )
        })}
      </nav>

      <div className="studio-sidebar-footer">
        <Tooltip
          key={`profile-${collapsed}`}
          disabled={!collapsed}
        >
          <TooltipTrigger
            render={
              <div
                className="studio-sidebar-profile"
                role="group"
                aria-label={auth?.user.name ?? 'Agency Administrator'}
                tabIndex={collapsed ? 0 : -1}
              />
            }
          >
            <div className="studio-sidebar-avatar" aria-hidden="true">
              {auth?.user.name.charAt(0).toUpperCase() || 'A'}
            </div>

            {!collapsed && (
              <div className="studio-sidebar-profile-text">
                <div className="studio-sidebar-profile-name">
                  {auth?.user.name ?? 'Agency Admin'}
                </div>
                <div className="studio-sidebar-profile-role">
                  {auth?.workspace.role ?? 'Administrator'}
                </div>
              </div>
            )}
          </TooltipTrigger>

          <TooltipContent side="right" sideOffset={8}>
            {auth?.user.name ?? 'Agency Administrator'}
          </TooltipContent>
        </Tooltip>
      </div>
    </aside>
  )
}
