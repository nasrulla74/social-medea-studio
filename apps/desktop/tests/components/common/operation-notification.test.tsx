import {
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  act,
  screen,
} from '@testing-library/react'

import type {
  ComponentProps,
} from 'react'

import {
  OperationNotification,
} from '@/components/common/OperationNotification'

import {
  renderWithProviders,
} from '../../helpers'

type NotificationProps =
  ComponentProps<typeof OperationNotification>

function setup(
  overrides: Partial<NotificationProps> = {}
) {
  const props: NotificationProps = {
    feedback: {
      id: 'notification-test-001',
      type: 'success',
      title: 'Client archived',
      description: 'Client archived successfully.',
    },
    onDismiss: vi.fn(),
    ...overrides,
  }

  const result = renderWithProviders(
    <OperationNotification {...props} />
  )

  return {
    ...result,
    props,
  }
}

describe('OperationNotification', () => {
  it('renders a success notification', () => {
    setup()

    expect(
      screen.getByRole('status')
    ).toHaveTextContent('Client archived')
  })

  it('renders the notification description', () => {
    setup()

    expect(
      screen.getByText(
        'Client archived successfully.'
      )
    ).toBeInTheDocument()
  })

  it('supports notifications without descriptions', () => {
    setup({
      feedback: {
        id: 'notification-test-002',
        type: 'success',
        title: 'Operation completed',
      },
    })

    expect(
      screen.getByRole('status')
    ).toHaveTextContent('Operation completed')
  })

  it('renders errors using the alert role', () => {
    setup({
      feedback: {
        id: 'notification-test-003',
        type: 'error',
        title: 'Operation failed',
        description: 'Please try again.',
      },
    })

    expect(
      screen.getByRole('alert')
    ).toHaveTextContent('Operation failed')
  })

  it('renders information notifications', () => {
    setup({
      feedback: {
        id: 'notification-test-004',
        type: 'info',
        title: 'Operation queued',
      },
    })

    expect(
      screen.getByRole('status')
    ).toHaveTextContent('Operation queued')
  })

  it('provides atomic accessible feedback', () => {
    setup()

    expect(
      screen.getByRole('status')
    ).toHaveAttribute('aria-atomic', 'true')
  })

  it('supports manual dismissal', async () => {
    const { user, props } = setup()

    await user.click(
      screen.getByRole('button', {
        name: 'Dismiss notification',
      })
    )

    expect(props.onDismiss)
      .toHaveBeenCalledTimes(1)
  })

  it('automatically dismisses after five seconds', () => {
    vi.useFakeTimers()

    const { props } = setup()

    act(() => {
      vi.advanceTimersByTime(4999)
    })

    expect(props.onDismiss)
      .not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(1)
    })

    expect(props.onDismiss)
      .toHaveBeenCalledTimes(1)
  })

  it('supports a custom dismissal duration', () => {
    vi.useFakeTimers()

    const { props } = setup({
      duration: 2000,
    })

    act(() => {
      vi.advanceTimersByTime(1999)
    })

    expect(props.onDismiss)
      .not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(1)
    })

    expect(props.onDismiss)
      .toHaveBeenCalledTimes(1)
  })

  it('does not automatically dismiss errors', () => {
    vi.useFakeTimers()

    const { props } = setup({
      feedback: {
        id: 'notification-test-005',
        type: 'error',
        title: 'Operation failed',
      },
    })

    act(() => {
      vi.advanceTimersByTime(60000)
    })

    expect(props.onDismiss)
      .not.toHaveBeenCalled()
  })

  it.each([0, -1000])(
    'disables automatic dismissal for duration %s',
    (duration) => {
      vi.useFakeTimers()

      const { props } = setup({ duration })

      act(() => {
        vi.advanceTimersByTime(60000)
      })

      expect(props.onDismiss)
        .not.toHaveBeenCalled()
    }
  )

  it('cleans up the dismissal timer on unmount', () => {
    vi.useFakeTimers()

    const { props, unmount } = setup()

    unmount()

    act(() => {
      vi.advanceTimersByTime(10000)
    })

    expect(props.onDismiss)
      .not.toHaveBeenCalled()
  })

  it('restarts the timer for a new notification', () => {
    vi.useFakeTimers()

    const { props, rerender } = setup()

    act(() => {
      vi.advanceTimersByTime(4000)
    })

    rerender(
      <OperationNotification
        {...props}
        feedback={{
          id: 'notification-test-006',
          type: 'success',
          title: 'Client restored',
        }}
      />
    )

    act(() => {
      vi.advanceTimersByTime(1000)
    })

    expect(props.onDismiss)
      .not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(4000)
    })

    expect(props.onDismiss)
      .toHaveBeenCalledTimes(1)
  })
})
