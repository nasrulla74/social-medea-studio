import { describe, expect, it, vi } from 'vitest'
import {
  render,
  screen,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { AppSidebar } from '@/components/layout/AppSidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { navigationItems } from '@/config/navigation'
import type { NavigationId } from '@/config/navigation'
import {
  SIDEBAR_STORAGE_KEY,
} from '@/hooks/useSidebarPreference'

function renderSidebar(
  activePage: NavigationId = 'clients'
) {
  const onNavigate = vi.fn()
  const user = userEvent.setup()

  const view = render(
    <TooltipProvider>
      <AppSidebar
        activePage={activePage}
        onNavigate={onNavigate}
      />
    </TooltipProvider>
  )

  return {
    ...view,
    user,
    onNavigate,
  }
}

const restricted = ['servers', 'billing', 'workflows', 'social-connections']
const visible = navigationItems.filter(item => !restricted.includes(item.id))

describe('AppSidebar', () => {
  it('renders the main navigation region', () => {
    renderSidebar()

    expect(
      screen.getByRole('navigation', {
        name: 'Main navigation',
      })
    ).toBeInTheDocument()
  })

  it('shows only unrestricted navigation without a workspace role', () => {
    renderSidebar()

    const navigation = screen.getByRole('navigation', {
      name: 'Main navigation',
    })

    expect(
      within(navigation).getAllByRole('button')
    ).toHaveLength(visible.length)
    for (const item of navigationItems.filter(item => restricted.includes(item.id))) {
      expect(within(navigation).queryByRole('button', { name: item.label })).not.toBeInTheDocument()
    }
  })

  it('provides accessible names for all navigation buttons', () => {
    renderSidebar()

    for (const item of visible) {
      expect(
        screen.getByRole('button', {
          name: item.label,
        })
      ).toBeInTheDocument()
    }
  })

  it('defaults to the collapsed sidebar', () => {
    renderSidebar()

    expect(
      screen.getByRole('complementary')
    ).toHaveClass('is-collapsed')
  })

  it('loads the expanded preference', () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, 'false')

    renderSidebar()

    expect(
      screen.getByRole('complementary')
    ).not.toHaveClass('is-collapsed')

    expect(
      screen.getByText('Appeul Nexus')
    ).toBeInTheDocument()
  })

  it('expands and collapses using the toggle', async () => {
    const { user } = renderSidebar()

    await user.click(
      screen.getByRole('button', {
        name: 'Expand sidebar',
      })
    )

    expect(
      screen.getByRole('complementary')
    ).not.toHaveClass('is-collapsed')

    await user.click(
      screen.getByRole('button', {
        name: 'Collapse sidebar',
      })
    )

    expect(
      screen.getByRole('complementary')
    ).toHaveClass('is-collapsed')
  })

  it('exposes the correct toggle accessibility state', async () => {
    const { user } = renderSidebar()

    const toggle = screen.getByRole('button', {
      name: 'Expand sidebar',
    })

    expect(toggle).toHaveAttribute(
      'aria-expanded',
      'false'
    )

    expect(toggle).toHaveAttribute(
      'aria-controls',
      'studio-main-navigation'
    )

    expect(
      screen.getByRole('navigation')
    ).toHaveAttribute('id', 'studio-main-navigation')

    await user.click(toggle)

    expect(
      screen.getByRole('button', {
        name: 'Collapse sidebar',
      })
    ).toHaveAttribute('aria-expanded', 'true')
  })

  it('marks only the active navigation item', () => {
    renderSidebar('clients')

    expect(
      screen.getByRole('button', { name: 'Clients' })
    ).toHaveAttribute('aria-current', 'page')

    expect(
      screen.getByRole('button', { name: 'Dashboard' })
    ).not.toHaveAttribute('aria-current')
  })

  it('calls onNavigate with the selected module', async () => {
    const { user, onNavigate } = renderSidebar()

    await user.click(
      screen.getByRole('button', {
        name: 'Brand Studio',
      })
    )

    expect(onNavigate).toHaveBeenCalledTimes(1)
    expect(onNavigate).toHaveBeenCalledWith('brand-studio')
  })

  it('does not navigate when toggling the sidebar', async () => {
    const { user, onNavigate } = renderSidebar()

    await user.click(
      screen.getByRole('button', {
        name: 'Expand sidebar',
      })
    )

    expect(onNavigate).not.toHaveBeenCalled()

    expect(
      screen.getByRole('button', { name: 'Clients' })
    ).toHaveAttribute('aria-current', 'page')
  })
})
