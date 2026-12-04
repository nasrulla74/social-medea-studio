import {
  describe,
  expect,
  it,
} from 'vitest'

import {
  screen,
  within,
  waitFor,
} from '@testing-library/react'

import {
  ClientsPage,
} from '@/features/clients/pages/ClientsPage'

import {
  renderWithProviders,
} from '../../helpers'

import {
  createClientServiceFixture,
} from './fixtures/client-service-fixture'

import {
  getActiveTestClient,
  getArchivedTestClient,
} from './fixtures/client-fixtures'

async function setup() {
  const fixture = createClientServiceFixture()

  const result = renderWithProviders(
    <ClientsPage />
  )

  await screen.findByRole('table', {
    name: 'Client directory',
  })

  await waitFor(() => {
    expect(
      screen.getByRole('button', {
        name: /Active Clients/i,
      })
    ).toBeInTheDocument()
  })

  return {
    ...fixture,
    ...result,
  }
}

function getClientRow(name: string) {
  const table = screen.getByRole('table', {
    name: 'Client directory',
  })

  const rows = within(table).getAllByRole('row')

  const row = rows.find((item) =>
    within(item).queryByText(name, {
      exact: true,
    })
  )

  if (!row) {
    throw new Error(
      `Client row not found: ${name}`
    )
  }

  return within(row)
}

async function showAllClients(
  user: ReturnType<
    typeof renderWithProviders
  >['user']
) {
  await user.selectOptions(
    screen.getByRole('combobox', {
      name: 'Rows',
    }),
    '100'
  )

  await waitFor(() => {
    expect(
      screen.getByText('Ocean Pearl Resort', {
        exact: true,
      })
    ).toBeInTheDocument()
  })

  await waitFor(() => {
    expect(
      getClientRow('Ocean Pearl Resort')
        .getByRole('button', {
          name: 'Archive client',
        })
    ).toBeEnabled()
  })
}

describe('Client directory lifecycle integration', () => {
  it('loads the default client directory', async () => {
    await setup()

    expect(
      screen.getByRole('heading', {
        name: 'Clients',
      })
    ).toBeInTheDocument()

    expect(
      screen.getByRole('table', {
        name: 'Client directory',
      })
    ).toBeInTheDocument()
  })

  it('displays active client row actions', async () => {
    const { user } = await setup()

    await showAllClients(user)

    const client = getActiveTestClient()
    const row = getClientRow(client.name)

    expect(
      row.getByRole('button', {
        name: 'View client',
      })
    ).toBeInTheDocument()

    expect(
      row.getByRole('button', {
        name: 'Edit client',
      })
    ).toBeInTheDocument()

    expect(
      row.getByRole('button', {
        name: 'Archive client',
      })
    ).toBeInTheDocument()

    expect(
      row.queryByRole('button', {
        name: 'Restore client',
      })
    ).not.toBeInTheDocument()
  })

  it('hides archived clients by default', async () => {
    const { user } = await setup()

    await showAllClients(user)

    const client = getArchivedTestClient()

    expect(
      screen.queryByText(client.name, {
        exact: true,
      })
    ).not.toBeInTheDocument()
  })

  it('displays archived client row actions', async () => {
    const { user } = await setup()

    await user.click(
      screen.getByRole('button', {
        name: 'Archived clients',
      })
    )

    const client = getArchivedTestClient()

    await screen.findByText(client.name, {
      exact: true,
    })

    const row = getClientRow(client.name)

    expect(
      row.getByRole('button', {
        name: 'View client',
      })
    ).toBeInTheDocument()

    expect(
      row.getByRole('button', {
        name: 'Restore client',
      })
    ).toBeInTheDocument()

    expect(
      row.queryByRole('button', {
        name: 'Edit client',
      })
    ).not.toBeInTheDocument()

    expect(
      row.queryByRole('button', {
        name: 'Archive client',
      })
    ).not.toBeInTheDocument()
  })

  it('opens the correct archive dialog', async () => {
    const { user } = await setup()

    await showAllClients(user)

    const client = getActiveTestClient()

    await user.click(
      getClientRow(client.name).getByRole(
        'button',
        { name: 'Archive client' }
      )
    )

    const dialog = within(
      await screen.findByRole('dialog')
    )

    expect(
      dialog.getByText(client.name)
    ).toBeInTheDocument()

    expect(
      dialog.getByRole('heading', {
        name: 'Archive client',
      })
    ).toBeInTheDocument()
  })

  it('cancels archive without changing the client', async () => {
    const {
      user,
      archive,
      service,
    } = await setup()

    await showAllClients(user)

    const client = getActiveTestClient()

    await user.click(
      getClientRow(client.name).getByRole(
        'button',
        { name: 'Archive client' }
      )
    )

    const dialog = within(
      await screen.findByRole('dialog')
    )

    await user.click(
      dialog.getByRole('button', {
        name: 'Cancel',
      })
    )

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog')
      ).not.toBeInTheDocument()
    })

    expect(archive).not.toHaveBeenCalled()

    expect(
      (await service.getById(client.id)).status
    ).toBe('active')

    expect(
      screen.getByText(client.name, {
        exact: true,
      })
    ).toBeInTheDocument()
  })

  it('archives a client and refreshes the directory', async () => {
    const {
      user,
      archive,
      service,
    } = await setup()

    await showAllClients(user)

    const client = getActiveTestClient()

    await user.click(
      getClientRow(client.name).getByRole(
        'button',
        { name: 'Archive client' }
      )
    )

    const dialog = within(
      await screen.findByRole('dialog')
    )

    await user.click(
      dialog.getByRole('button', {
        name: 'Archive client',
      })
    )

    await waitFor(() => {
      expect(
        screen.queryByText(client.name, {
          exact: true,
        })
      ).not.toBeInTheDocument()
    })

    expect(archive).toHaveBeenCalledTimes(1)

    expect(
      (await service.getById(client.id)).status
    ).toBe('archived')

    expect(
      await screen.findByText('Client archived', {
        exact: true,
      })
    ).toBeInTheDocument()
  })

  it('restores an archived client', async () => {
    const {
      user,
      restore,
      service,
    } = await setup()

    const client = getArchivedTestClient()

    await user.click(
      screen.getByRole('button', {
        name: 'Archived clients',
      })
    )

    await screen.findByText(client.name, {
      exact: true,
    })

    await waitFor(() => {
      expect(
        getClientRow(client.name).getByRole(
          'button',
          { name: 'Restore client' }
        )
      ).toBeEnabled()
    })

    await user.click(
      getClientRow(client.name).getByRole(
        'button',
        { name: 'Restore client' }
      )
    )

    const dialog = within(
      await screen.findByRole('dialog')
    )

    await user.selectOptions(
      dialog.getByRole('combobox'),
      'active'
    )

    await user.click(
      dialog.getByRole('button', {
        name: 'Restore client',
      })
    )

    await waitFor(() => {
      expect(
        screen.queryByText(client.name, {
          exact: true,
        })
      ).not.toBeInTheDocument()
    })

    expect(restore).toHaveBeenCalledTimes(1)

    expect(
      (await service.getById(client.id)).status
    ).toBe('active')

    expect(
      await screen.findByText('Client restored', {
        exact: true,
      })
    ).toBeInTheDocument()
  })

  it('refreshes statistics after archiving', async () => {
    const {
      user,
      service,
      getStatistics,
    } = await setup()

    await showAllClients(user)

    const before = await service.getStatistics()
    const client = getActiveTestClient()

    getStatistics.mockClear()

    await user.click(
      getClientRow(client.name).getByRole(
        'button',
        { name: 'Archive client' }
      )
    )

    const dialog = within(
      await screen.findByRole('dialog')
    )

    await user.click(
      dialog.getByRole('button', {
        name: 'Archive client',
      })
    )

    await screen.findByText('Client archived', {
      exact: true,
    })

    expect(getStatistics).toHaveBeenCalled()

    const after = await service.getStatistics()

    expect(after.totalClients)
      .toBe(before.totalClients)

    expect(after.byStatus.active)
      .toBe(before.byStatus.active - 1)

    expect(after.byStatus.archived)
      .toBe(before.byStatus.archived + 1)
  })

  it('displays archive errors and supports retry', async () => {
    const {
      user,
      archive,
      service,
    } = await setup()

    await showAllClients(user)

    const client = getActiveTestClient()

    archive.mockRejectedValueOnce(
      new Error('Temporary service failure')
    )

    await user.click(
      getClientRow(client.name).getByRole(
        'button',
        { name: 'Archive client' }
      )
    )

    const dialog = within(
      await screen.findByRole('dialog')
    )

    await user.click(
      dialog.getByRole('button', {
        name: 'Archive client',
      })
    )

    expect(
      await dialog.findByRole('alert')
    ).toHaveTextContent(
      'Temporary service failure'
    )

    expect(
      (await service.getById(client.id)).status
    ).toBe('active')

    await user.click(
      dialog.getByRole('button', {
        name: 'Try again',
      })
    )

    await screen.findByText('Client archived', {
      exact: true,
    })

    expect(archive).toHaveBeenCalledTimes(2)

    expect(
      (await service.getById(client.id)).status
    ).toBe('archived')
  })

  it('reconciles selection after archiving', async () => {
    const { user } = await setup()

    await showAllClients(user)

    const client = getActiveTestClient()

    const getCheckbox = () =>
      getClientRow(client.name).getByRole(
        'checkbox',
        { name: `Select ${client.name}` }
      )

    await waitFor(() => {
      const table = screen.getByRole('table', {
        name: 'Client directory',
      })

      expect(table.parentElement)
        .toHaveAttribute('aria-busy', 'false')

      expect(getCheckbox())
        .not.toHaveAttribute('aria-disabled', 'true')

      expect(getCheckbox()).not.toBeChecked()
    })

    await user.click(getCheckbox())

    await waitFor(() => {
      expect(getCheckbox()).toBeChecked()
    })

    expect(
      screen.getByText(/1 selected/i)
    ).toBeInTheDocument()

    await user.click(
      getClientRow(client.name).getByRole(
        'button',
        { name: 'Archive client' }
      )
    )

    const dialog = within(
      await screen.findByRole('dialog')
    )

    await user.click(
      dialog.getByRole('button', {
        name: 'Archive client',
      })
    )

    await screen.findByText('Client archived', {
      exact: true,
    })

    await waitFor(() => {
      expect(
        screen.queryByRole('checkbox', {
          name: `Select ${client.name}`,
        })
      ).not.toBeInTheDocument()

      expect(
        screen.queryByText(/1 selected/i)
      ).not.toBeInTheDocument()

      const table = screen.getByRole('table', {
        name: 'Client directory',
      })

      for (
        const checkbox of
        within(table).getAllByRole('checkbox')
      ) {
        expect(checkbox).not.toBeChecked()
      }
    })
  })

  it('allows dismissing operation notifications', async () => {
    const { user } = await setup()

    await showAllClients(user)

    const client = getActiveTestClient()

    await user.click(
      getClientRow(client.name).getByRole(
        'button',
        { name: 'Archive client' }
      )
    )

    const dialog = within(
      await screen.findByRole('dialog')
    )

    await user.click(
      dialog.getByRole('button', {
        name: 'Archive client',
      })
    )

    await screen.findByText('Client archived', {
      exact: true,
    })

    await user.click(
      screen.getByRole('button', {
        name: 'Dismiss notification',
      })
    )

    expect(
      screen.queryByText('Client archived', {
        exact: true,
      })
    ).not.toBeInTheDocument()
  })
})

describe('Directory statistics and pagination integration', () => {
  function getStatistic(label: string) {
    return screen.getByRole('button', {
      name: new RegExp(label, 'i'),
    })
  }

  async function expectStatistic(
    label: string,
    value: number
  ) {
    await waitFor(() => {
      expect(
        within(getStatistic(label)).getByText(
          String(value),
          { exact: true }
        )
      ).toBeInTheDocument()
    })
  }

  async function waitForDirectory() {
    await waitFor(() => {
      const table = screen.getByRole('table', {
        name: 'Client directory',
      })

      expect(table.parentElement)
        .toHaveAttribute('aria-busy', 'false')
    })
  }

  it('updates rendered statistics after archiving', async () => {
    const { user } = await setup()

    await showAllClients(user)
    await waitForDirectory()

    await expectStatistic('Total Clients', 30)
    await expectStatistic('Active Clients', 18)

    const client = getActiveTestClient()

    await user.click(
      getClientRow(client.name).getByRole(
        'button',
        { name: 'Archive client' }
      )
    )

    const dialog = within(
      await screen.findByRole('dialog')
    )

    await user.click(
      dialog.getByRole('button', {
        name: 'Archive client',
      })
    )

    await screen.findByText('Client archived', {
      exact: true,
    })

    await expectStatistic('Total Clients', 30)
    await expectStatistic('Active Clients', 17)
  })

  it('updates rendered statistics after restoring', async () => {
    const { user } = await setup()

    await expectStatistic('Total Clients', 30)
    await expectStatistic('Active Clients', 18)

    await user.click(
      screen.getByRole('button', {
        name: 'Archived clients',
      })
    )

    const client = getArchivedTestClient()

    await screen.findByText(client.name, {
      exact: true,
    })

    await waitForDirectory()

    await user.click(
      getClientRow(client.name).getByRole(
        'button',
        { name: 'Restore client' }
      )
    )

    const dialog = within(
      await screen.findByRole('dialog')
    )

    await user.selectOptions(
      dialog.getByRole('combobox'),
      'active'
    )

    await user.click(
      dialog.getByRole('button', {
        name: 'Restore client',
      })
    )

    await screen.findByText('Client restored', {
      exact: true,
    })

    await expectStatistic('Total Clients', 30)
    await expectStatistic('Active Clients', 19)
  })

  it('returns to a valid page when the last page becomes empty', async () => {
    const {
      user,
      service,
      queryClient,
    } = await setup()

    const directory = await service.list({
      page: 1,
      pageSize: 100,
    })

    // Reduce the default directory to 26 clients.
    // Page 2 will then contain exactly one client.
    await service.archive(directory.items[0].id)

    await queryClient.invalidateQueries()

    await waitForDirectory()

    await waitFor(() => {
      expect(
        screen.getByText(/Page 1 of 2/i)
      ).toBeInTheDocument()
    })

    await user.click(
      screen.getByRole('button', {
        name: 'Last page',
      })
    )

    await waitFor(() => {
      expect(
        screen.getByText(/Page 2 of 2/i)
      ).toBeInTheDocument()
    })

    await waitForDirectory()

    const table = screen.getByRole('table', {
      name: 'Client directory',
    })

    const rows = within(table).getAllByRole('row')

    expect(rows).toHaveLength(2)

    await user.click(
      within(rows[1]).getByRole('button', {
        name: 'Archive client',
      })
    )

    const dialog = within(
      await screen.findByRole('dialog')
    )

    await user.click(
      dialog.getByRole('button', {
        name: 'Archive client',
      })
    )

    await screen.findByText('Client archived', {
      exact: true,
    })

    await waitFor(() => {
      expect(
        screen.getByText(/Page 1 of 1/i)
      ).toBeInTheDocument()

      const currentTable = screen.getByRole(
        'table',
        { name: 'Client directory' }
      )

      expect(
        within(currentTable).getAllByRole('row')
      ).toHaveLength(26)
    })

    expect(
      screen.getByRole('button', {
        name: 'Next page',
      })
    ).toBeDisabled()

    expect(
      screen.getByRole('button', {
        name: 'Previous page',
      })
    ).toBeDisabled()
  })

  it('clears selection when changing pages', async () => {
    const { user } = await setup()

    await waitForDirectory()

    const table = screen.getByRole('table', {
      name: 'Client directory',
    })

    const rows = within(table).getAllByRole('row')

    await user.click(
      within(rows[1]).getByRole('checkbox')
    )

    await waitFor(() => {
      expect(
        screen.getByText(/1 selected/i)
      ).toBeInTheDocument()
    })

    await user.click(
      screen.getByRole('button', {
        name: 'Next page',
      })
    )

    await waitFor(() => {
      expect(
        screen.getByText(/Page 2 of 2/i)
      ).toBeInTheDocument()
    })

    await waitForDirectory()

    expect(
      screen.queryByText(/1 selected/i)
    ).not.toBeInTheDocument()

    const currentTable = screen.getByRole(
      'table',
      { name: 'Client directory' }
    )

    for (
      const checkbox of
      within(currentTable).getAllByRole('checkbox')
    ) {
      expect(checkbox).not.toBeChecked()
    }
  })
})
