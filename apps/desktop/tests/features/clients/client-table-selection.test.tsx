import { useState } from 'react'

import {
  describe,
  expect,
  it,
} from 'vitest'

import {
  screen,
  waitFor,
} from '@testing-library/react'

import {
  ClientDirectoryTable,
} from '@/features/clients/components/directory/ClientDirectoryTable'

import {
  renderWithProviders,
} from '../../helpers'

import {
  getActiveTestClient,
  getTestClient,
} from './fixtures/client-fixtures'

const clients = [
  getActiveTestClient(),
  getTestClient('onboarding'),
]

function ControlledTable() {
  const [rowSelection, setRowSelection] =
    useState<Record<string, true>>({})

  return (
    <>
      <output data-testid="selection-state">
        {JSON.stringify(rowSelection)}
      </output>

      <ClientDirectoryTable
        clients={clients}
        rowSelection={rowSelection}
        onRowSelectionChange={setRowSelection}
      />
    </>
  )
}

describe('ClientDirectoryTable selection', () => {
  it('updates parent selection state', async () => {
    const { user } = renderWithProviders(
      <ControlledTable />
    )

    const client = clients[0]

    await user.click(
      screen.getByRole('checkbox', {
        name: `Select ${client.name}`,
      })
    )

    await waitFor(() => {
      expect(
        screen.getByTestId('selection-state')
      ).toHaveTextContent(
        JSON.stringify({
          [client.id]: true,
        })
      )
    })
  })

  it('updates the rendered checkbox', async () => {
    const { user } = renderWithProviders(
      <ControlledTable />
    )

    const client = clients[0]

    await user.click(
      screen.getByRole('checkbox', {
        name: `Select ${client.name}`,
      })
    )

    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', {
          name: `Select ${client.name}`,
        })
      ).toBeChecked()
    })
  })

  it('supports selecting multiple clients', async () => {
    const { user } = renderWithProviders(
      <ControlledTable />
    )

    for (const client of clients) {
      await user.click(
        screen.getByRole('checkbox', {
          name: `Select ${client.name}`,
        })
      )
    }

    await waitFor(() => {
      const selection = JSON.parse(
        screen.getByTestId('selection-state')
          .textContent ?? '{}'
      )

      expect(selection).toEqual({
        [clients[0].id]: true,
        [clients[1].id]: true,
      })
    })
  })

  it('supports selecting all clients', async () => {
    const { user } = renderWithProviders(
      <ControlledTable />
    )

    await user.click(
      screen.getByRole('checkbox', {
        name: 'Select all clients on this page',
      })
    )

    await waitFor(() => {
      for (const client of clients) {
        expect(
          screen.getByRole('checkbox', {
            name: `Select ${client.name}`,
          })
        ).toBeChecked()
      }
    })
  })

  it('supports deselecting a client', async () => {
    const { user } = renderWithProviders(
      <ControlledTable />
    )

    const client = clients[0]

    const getCheckbox = () =>
      screen.getByRole('checkbox', {
        name: `Select ${client.name}`,
      })

    await user.click(getCheckbox())

    await waitFor(() => {
      expect(getCheckbox()).toBeChecked()
    })

    await user.click(getCheckbox())

    await waitFor(() => {
      expect(getCheckbox()).not.toBeChecked()

      expect(
        screen.getByTestId('selection-state')
      ).toHaveTextContent('{}')
    })
  })
})
