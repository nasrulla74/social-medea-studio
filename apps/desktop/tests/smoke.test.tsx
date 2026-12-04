import { useState } from 'react'

import {
  describe,
  expect,
  it,
} from 'vitest'

import {
  render,
  screen,
} from '@testing-library/react'

import userEvent from '@testing-library/user-event'

import {
  onlineManager,
} from '@tanstack/react-query'

import { cn } from '@/lib/utils'

import {
  useOnlineStatus,
} from '@/hooks/useOnlineStatus'

function Counter() {
  const [count, setCount] = useState(0)

  return (
    <button
      type="button"
      onClick={() => setCount((value) => value + 1)}
    >
      Count: {count}
    </button>
  )
}

function NetworkIndicator() {
  const isOnline = useOnlineStatus()

  return (
    <div role="status">
      {isOnline ? 'Online' : 'Offline'}
    </div>
  )
}

describe('Desktop testing environment', () => {
  it('runs basic assertions', () => {
    expect(2 + 2).toBe(4)
  })

  it('provides a browser document', () => {
    expect(document.body).toBeInTheDocument()
  })

  it('supports React rendering', () => {
    render(<Counter />)

    expect(
      screen.getByRole('button', {
        name: 'Count: 0',
      })
    ).toBeInTheDocument()
  })

  it('supports user interactions', async () => {
    const user = userEvent.setup()

    render(<Counter />)

    await user.click(
      screen.getByRole('button', {
        name: 'Count: 0',
      })
    )

    expect(
      screen.getByRole('button', {
        name: 'Count: 1',
      })
    ).toBeInTheDocument()
  })

  it('resolves application source aliases', () => {
    expect(
      cn('px-2', 'px-4')
    ).toBe('px-4')
  })

  it('supports browser storage', () => {
    localStorage.setItem(
      'test-preference',
      'dark'
    )

    expect(
      localStorage.getItem('test-preference')
    ).toBe('dark')
  })

  it('isolates browser storage between tests', () => {
    expect(
      localStorage.getItem('test-preference')
    ).toBeNull()
  })

  it('supports TanStack Query online state', () => {
    expect(
      onlineManager.isOnline()
    ).toBe(true)

    onlineManager.setOnline(false)

    expect(
      onlineManager.isOnline()
    ).toBe(false)
  })

  it('resets online state between tests', () => {
    expect(
      onlineManager.isOnline()
    ).toBe(true)
  })

  it('renders application network status', () => {
    render(<NetworkIndicator />)

    expect(
      screen.getByRole('status')
    ).toHaveTextContent('Online')
  })
})
