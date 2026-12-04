import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Users } from 'lucide-react'

import {
  CLIENT_STATUS_LABELS,
  type ClientStatus,
} from '@social-medea/shared-types'

import {
  ClientStatusBadge,
} from '@/features/clients/components/common/ClientStatusBadge'

import {
  ClientStatCard,
} from '@/features/clients/components/directory/ClientStatCard'

const statusCases = [
  ['lead', 'bg-neutral'],
  ['onboarding', 'bg-info'],
  ['active', 'bg-success'],
  ['on_hold', 'bg-warning'],
  ['inactive', 'bg-neutral'],
  ['archived', 'bg-neutral'],
] as const satisfies ReadonlyArray<
  readonly [ClientStatus, string]
>

describe('Client status theme colors', () => {
  it.each(statusCases)(
    'uses the semantic color for %s',
    (status, color) => {
      const { container } = render(
        <ClientStatusBadge status={status} />
      )

      const indicator = container.querySelector(
        '[aria-hidden="true"]'
      )

      expect(indicator).toHaveClass(color)

      expect(
        screen.getByText(CLIENT_STATUS_LABELS[status])
      ).toBeVisible()
    }
  )

  it('preserves custom classes', () => {
    render(
      <ClientStatusBadge
        status="active"
        className="custom-status"
      />
    )

    expect(screen.getByText('Active')).toHaveClass(
      'custom-status'
    )
  })
})

describe('Client statistics theme appearance', () => {
  const props = {
    label: 'Total Clients',
    value: 30,
    icon: Users,
    description: 'Including archived',
  }

  it('renders the statistics value and description', () => {
    render(<ClientStatCard {...props} />)

    expect(screen.getByText('Total Clients')).toBeVisible()
    expect(screen.getByText('30')).toBeVisible()
    expect(screen.getByText('Including archived')).toBeVisible()
  })

  it('uses the theme-aware value foreground', () => {
    render(<ClientStatCard {...props} />)

    expect(screen.getByText('30')).toHaveClass(
      'text-card-foreground'
    )
  })

  it('uses a muted surface and border when selected', () => {
    const { container } = render(
      <ClientStatCard
        {...props}
        selected
        onClick={vi.fn()}
      />
    )

    expect(
      container.querySelector('.border-ring.bg-muted')
    ).toBeInTheDocument()

    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  })

  it('does not apply the selected surface when unselected', () => {
    const { container } = render(
      <ClientStatCard
        {...props}
        selected={false}
        onClick={vi.fn()}
      />
    )

    expect(
      container.querySelector('.border-ring.bg-muted')
    ).not.toBeInTheDocument()

    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-pressed',
      'false'
    )
  })

  it('preserves the compact minimum height', () => {
    render(
      <ClientStatCard {...props} onClick={vi.fn()} />
    )

    expect(screen.getByRole('button')).toHaveClass(
      'min-h-[76px]'
    )
  })

  it('supports reduced motion', () => {
    render(
      <ClientStatCard {...props} onClick={vi.fn()} />
    )

    expect(screen.getByRole('button')).toHaveClass(
      'motion-reduce:transition-none'
    )
  })

  it('provides keyboard focus styling', () => {
    render(
      <ClientStatCard {...props} onClick={vi.fn()} />
    )

    expect(screen.getByRole('button')).toHaveClass(
      'focus-visible:outline-2',
      'focus-visible:-outline-offset-2',
      'focus-visible:outline-ring'
    )
  })

  it('preserves click interaction', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()

    render(
      <ClientStatCard {...props} onClick={onClick} />
    )

    await user.click(screen.getByRole('button'))

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('supports keyboard activation', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()

    render(
      <ClientStatCard {...props} onClick={onClick} />
    )

    await user.tab()

    expect(screen.getByRole('button')).toHaveFocus()

    await user.keyboard('{Enter}')

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('renders without a button when no action is supplied', () => {
    render(<ClientStatCard {...props} />)

    expect(
      screen.queryByRole('button')
    ).not.toBeInTheDocument()
  })
})
