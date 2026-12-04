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
  ClientRestoreDialog,
} from '@/features/clients/components/directory/ClientRestoreDialog'

import {
  renderWithProviders,
} from '../../helpers'

import {
  getActiveTestClient,
  getArchivedTestClient,
} from './fixtures/client-fixtures'

type DialogProps =
  ComponentProps<typeof ClientRestoreDialog>

function setup(
  overrides: Partial<DialogProps> = {}
) {
  const props: DialogProps = {
    client: getArchivedTestClient(),
    open: true,
    onOpenChange: vi.fn(),
    onConfirm: vi.fn(),
    ...overrides,
  }

  const result = renderWithProviders(
    <ClientRestoreDialog {...props} />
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

describe('ClientRestoreDialog', () => {
  it('renders the confirmation dialog', () => {
    const { dialog } = setup()

    expect(
      dialog.getByRole('heading', {
        name: 'Restore client',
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

  it('defaults to inactive status', () => {
    const { dialog } = setup()

    expect(
      dialog.getByRole('combobox')
    ).toHaveValue('inactive')
  })

  it('provides five valid restore statuses', () => {
    const { dialog } = setup()

    const select = dialog.getByRole('combobox')

    const options = within(select)
      .getAllByRole('option')
      .map((option) =>
        option.getAttribute('value')
      )

    expect(options).toEqual([
      'lead',
      'onboarding',
      'active',
      'on_hold',
      'inactive',
    ])
  })

  it('excludes archived from restore statuses', () => {
    const { dialog } = setup()

    expect(
      dialog.queryByRole('option', {
        name: 'Archived',
      })
    ).not.toBeInTheDocument()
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

  it('submits the default inactive status', async () => {
    const { dialog, props, user } = setup()

    await user.click(
      dialog.getByRole('button', {
        name: 'Restore client',
      })
    )

    expect(props.onConfirm)
      .toHaveBeenCalledWith({
        status: 'inactive',
        reason: undefined,
      })
  })

  it.each([
    'lead',
    'onboarding',
    'active',
    'on_hold',
    'inactive',
  ])(
    'submits the selected %s status',
    async (status) => {
      const { dialog, props, user } = setup()

      await user.selectOptions(
        dialog.getByRole('combobox'),
        status
      )

      await user.click(
        dialog.getByRole('button', {
          name: 'Restore client',
        })
      )

      expect(props.onConfirm)
        .toHaveBeenCalledTimes(1)

      expect(props.onConfirm)
        .toHaveBeenCalledWith({
          status,
          reason: undefined,
        })
    }
  )

  it('submits a trimmed restore reason', async () => {
    const { dialog, props, user } = setup()

    await user.selectOptions(
      dialog.getByRole('combobox'),
      'active'
    )

    await user.type(
      dialog.getByLabelText('Reason (optional)'),
      '  Contract renewed  '
    )

    await user.click(
      dialog.getByRole('button', {
        name: 'Restore client',
      })
    )

    expect(props.onConfirm)
      .toHaveBeenCalledWith({
        status: 'active',
        reason: 'Contract renewed',
      })
  })

  it('updates the status description', async () => {
    const { dialog, user } = setup()

    await user.selectOptions(
      dialog.getByRole('combobox'),
      'active'
    )

    expect(
      dialog.getByText(
        'Return this client to active operations.'
      )
    ).toBeInTheDocument()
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

  it('disables controls while restoring', () => {
    const { dialog } = setup({
      isPending: true,
    })

    expect(
      dialog.getByRole('combobox')
    ).toBeDisabled()

    expect(
      dialog.getByLabelText('Reason (optional)')
    ).toBeDisabled()

    expect(
      dialog.getByRole('button', {
        name: 'Cancel',
      })
    ).toBeDisabled()

    expect(
      dialog.getByRole('button', {
        name: 'Restoring...',
      })
    ).toBeDisabled()
  })

  it('prevents submission while pending', async () => {
    const { dialog, props, user } = setup({
      isPending: true,
    })

    await user.click(
      dialog.getByRole('button', {
        name: 'Restoring...',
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
    ).toHaveTextContent(
      'Connection unavailable.'
    )

    await user.click(button)

    expect(props.onConfirm)
      .not.toHaveBeenCalled()
  })

  it('displays a mutation error', () => {
    const { dialog } = setup({
      error: 'Unable to restore client.',
    })

    expect(
      dialog.getByRole('alert')
    ).toHaveTextContent(
      'Unable to restore client.'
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

  it('disables restore for non-archived clients', () => {
    const { dialog } = setup({
      client: getActiveTestClient(),
    })

    expect(
      dialog.getByRole('button', {
        name: 'Restore client',
      })
    ).toBeDisabled()
  })

  it('explains that integrations are not restarted', () => {
    const { dialog } = setup()

    expect(
      dialog.getByText(
        /does not automatically reconnect social accounts/i
      )
    ).toBeInTheDocument()
  })
})
