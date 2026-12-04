import {
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  screen,
  within,
} from '@testing-library/react'

import type {
  ComponentProps,
} from 'react'

import {
  ClientArchiveDialog,
} from '@/features/clients/components/directory/ClientArchiveDialog'

import {
  renderWithProviders,
} from '../../helpers'

import {
  getActiveTestClient,
  getArchivedTestClient,
} from './fixtures/client-fixtures'

type DialogProps =
  ComponentProps<typeof ClientArchiveDialog>

function setup(
  overrides: Partial<DialogProps> = {}
) {
  const props: DialogProps = {
    client: getActiveTestClient(),
    open: true,
    onOpenChange: vi.fn(),
    onConfirm: vi.fn(),
    ...overrides,
  }

  const result = renderWithProviders(
    <ClientArchiveDialog {...props} />
  )

  const dialog = within(
    screen.getByRole('dialog')
  )

  return {
    ...result,
    props,
    dialog,
  }
}

describe('ClientArchiveDialog', () => {
  it('renders the confirmation dialog', () => {
    const { dialog } = setup()

    expect(
      dialog.getByRole('heading', {
        name: 'Archive client',
      })
    ).toBeInTheDocument()
  })

  it('displays the selected client identity', () => {
    const { dialog, props } = setup()

    expect(
      dialog.getByText(props.client.name)
    ).toBeInTheDocument()

    expect(
      dialog.getByText(props.client.code)
    ).toBeInTheDocument()
  })

  it('explains that associated records are retained', () => {
    const { dialog } = setup()

    expect(
      dialog.getByText(
        /associated records are retained/i
      )
    ).toBeInTheDocument()
  })

  it('starts with an empty reason', () => {
    const { dialog } = setup()

    expect(
      dialog.getByLabelText('Reason (optional)')
    ).toHaveValue('')
  })

  it('limits the reason to 500 characters', () => {
    const { dialog } = setup()

    expect(
      dialog.getByLabelText('Reason (optional)')
    ).toHaveAttribute('maxlength', '500')
  })

  it('submits without an optional reason', async () => {
    const { dialog, props, user } = setup()

    await user.click(
      dialog.getByRole('button', {
        name: 'Archive client',
      })
    )

    expect(props.onConfirm)
      .toHaveBeenCalledTimes(1)

    expect(props.onConfirm)
      .toHaveBeenCalledWith({
        reason: undefined,
      })
  })

  it('submits a trimmed archive reason', async () => {
    const { dialog, props, user } = setup()

    await user.type(
      dialog.getByLabelText('Reason (optional)'),
      '  Contract completed  '
    )

    await user.click(
      dialog.getByRole('button', {
        name: 'Archive client',
      })
    )

    expect(props.onConfirm)
      .toHaveBeenCalledWith({
        reason: 'Contract completed',
      })
  })

  it('updates the reason character count', async () => {
    const { dialog, user } = setup()

    await user.type(
      dialog.getByLabelText('Reason (optional)'),
      'Test'
    )

    expect(
      dialog.getByText('4/500')
    ).toBeInTheDocument()
  })

  it('cancels without submitting', async () => {
    const { dialog, props, user } = setup()

    await user.click(
      dialog.getByRole('button', {
        name: 'Cancel',
      })
    )

    expect(props.onOpenChange)
      .toHaveBeenCalledWith(false)

    expect(props.onConfirm)
      .not.toHaveBeenCalled()
  })

  it('disables controls while archiving', () => {
    const { dialog } = setup({
      isPending: true,
    })

    expect(
      dialog.getByRole('button', {
        name: 'Archiving...',
      })
    ).toBeDisabled()

    expect(
      dialog.getByRole('button', {
        name: 'Cancel',
      })
    ).toBeDisabled()

    expect(
      dialog.getByLabelText('Reason (optional)')
    ).toBeDisabled()
  })

  it('prevents submission while pending', async () => {
    const { dialog, props, user } = setup({
      isPending: true,
    })

    await user.click(
      dialog.getByRole('button', {
        name: 'Archiving...',
      })
    )

    expect(props.onConfirm)
      .not.toHaveBeenCalled()
  })

  it('prevents offline submission', async () => {
    const { dialog, props, user } = setup({
      isOnline: false,
      error: 'Connection unavailable.',
    })

    const button = dialog.getByRole('button', {
      name: 'Offline',
    })

    expect(button).toBeDisabled()

    expect(
      dialog.getByRole('alert')
    ).toHaveTextContent('Connection unavailable.')

    await user.click(button)

    expect(props.onConfirm)
      .not.toHaveBeenCalled()
  })

  it('displays a mutation error', () => {
    const { dialog } = setup({
      error: 'Unable to archive client.',
    })

    expect(
      dialog.getByRole('alert')
    ).toHaveTextContent(
      'Unable to archive client.'
    )
  })

  it('allows retry after a mutation failure', async () => {
    const { dialog, props, user } = setup({
      error: 'Temporary service failure.',
    })

    await user.click(
      dialog.getByRole('button', {
        name: 'Try again',
      })
    )

    expect(props.onConfirm)
      .toHaveBeenCalledTimes(1)
  })

  it('displays paused operation feedback', () => {
    const { dialog } = setup({
      isPending: true,
      isPaused: true,
      isOnline: false,
    })

    expect(
      dialog.getByRole('status')
    ).toHaveTextContent(
      /waiting for a network connection/i
    )

    expect(
      dialog.getByRole('button', {
        name: 'Waiting for connection...',
      })
    ).toBeDisabled()
  })

  it('disables archive for archived clients', () => {
    const { dialog } = setup({
      client: getArchivedTestClient(),
    })

    expect(
      dialog.getByRole('button', {
        name: 'Archive client',
      })
    ).toBeDisabled()
  })
})
