import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { OdooPanel } from '@/features/servers/OdooPanel'
import { odooRequest, type OdooRequest } from '@/features/servers/odoo'
import type { ManagedServer } from '@/features/servers/types'

const id = '12345678-1234-4123-8123-123456789abc'
const server: ManagedServer = {
  id,
  host: 'demo.invalid',
  port: 22,
  name: 'Demo',
  username: 'root',
  authType: 'key',
  createdAt: '',
  updatedAt: '',
  fingerprint: '',
}
const create = {
  serverId: id,
  op: 'create',
  login: 'owner@example.com',
  name: 'Studio',
  password: 'Example-only-123',
}
it.each([16, 17, 18, 19, 20])('accepts official Odoo %i', (major) => {
  expect(odooRequest.parse({ ...create, version: major + '.0' }).op).toBe('create')
})
it.each([
  { ...create, version: '19.0;id' },
  { ...create, version: '15.0' },
  { ...create, version: '19.0', password: 'short' },
  { op: 'restore', id: '../path', name: 'New' },
  { op: 'download', id, path: '/etc/passwd' },
  { op: 'domain', id, domain: 'site.com;id', email: 'example@example.org' },
  { op: 'domain', id, domain: '*.example.org', email: 'example@example.org' },
  { op: 'configure', id, settings: { workers: 100, cron: 1, timeout: 30, log: 'info' } },
  {
    op: 'configure',
    id,
    settings: { workers: 1, cron: 1, timeout: 30, log: 'info', db_password: 'hidden' },
  },
  { op: 'delete', id },
  { op: 'deleteInstance', id, confirm: '12345678' },
  { op: 'deleteBackup', id, confirm: '99999999' },
  { op: 'repair', id, backupId: '../bad' },
  { op: 'scheduled', id },
  { op: 'schedule', id, settings: null, source: 'untrusted' },
  { op: 'schedule', id, settings: { day: 'daily', time: '24:00', keep: 3 } },
  { op: 'schedule', id, settings: { day: 'daily', time: '01:00', keep: 0 } },
  { op: 'upload', path: '/etc/passwd' },
])('rejects unsafe inputs', (request) => {
  expect(odooRequest.safeParse({ serverId: id, ...request }).success).toBe(false)
})
it('lists Orbit instances, backs up and restores to a separate instance', async () => {
  const odoo = vi.fn(async (_w: string, request: OdooRequest) => {
    if (request.op === 'list')
      return {
        inventory: {
          instances: [
            {
              id,
              source: 'Orbit',
              name: 'Existing',
              version: '17.0',
              state: 'running',
              port: 8069,
              domain: '',
              settings: null,
            },
          ],
          backups: [
            {
              id,
              name: 'Saved',
              sha256: 'a'.repeat(64),
              size: 1000,
              addons: true,
              created: '2026-01-01',
              version: '17.0',
            },
          ],
          skipped: 0,
        },
      }
    return { id }
  })
  vi.stubGlobal('desktopManagedServers', { odoo })
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <OdooPanel server={server} workspaceId="demo" />
      </QueryClientProvider>,
    )
    await screen.findByText('Existing')
    expect(screen.getByLabelText('Delete in Orbit').hasAttribute('disabled')).toBe(true)
    fireEvent.click(screen.getByLabelText('Schedule backups'))
    fireEvent.click(screen.getByText('Add time (UTC)'))
    fireEvent.change(screen.getByLabelText('UTC time 2'), { target: { value: '17:30' } })
    fireEvent.submit(screen.getByLabelText('Time (UTC)').closest('form')!)
    await screen.findByText(/Schedule backups completed/)
    expect(odoo).toHaveBeenCalledWith('demo', {
      serverId: id,
      op: 'schedule',
      id,
      settings: { day: 'daily', time: '02:00', additional: [{ day: 'daily', time: '17:30' }], keep: 7 },
    })
    fireEvent.click(screen.getByLabelText('Back up with addons'))
    await screen.findByText('Saved')
    expect(odoo).toHaveBeenCalledWith('demo', { serverId: id, op: 'backup', id })
    fireEvent.click(screen.getByLabelText('Restore as new instance'))
    fireEvent.change(screen.getByLabelText('Instance name'), { target: { value: 'Restored' } })
    fireEvent.submit(screen.getByLabelText('Instance name').closest('form')!)
    await screen.findByText(/Scheduled jobs are disabled/)
    expect(odoo).toHaveBeenCalledWith('demo', { serverId: id, op: 'restore', id, name: 'Restored' })
  } finally {
    vi.unstubAllGlobals()
  }
})

it('keeps transfer controls available when Docker inventory fails', async () => {
  const odoo = vi.fn(async () => ({
    inventory: {
      instances: [],
      skipped: 0,
      dockerWarning: 'Docker unavailable.',
      backups: [
        {
          id,
          name: 'Saved',
          sha256: 'a'.repeat(64),
          size: 1000,
          addons: true,
          created: '2026-01-01',
          version: '17.0',
        },
      ],
    },
  }))
  vi.stubGlobal('desktopManagedServers', { odoo })
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <OdooPanel server={server} workspaceId="demo" />
      </QueryClientProvider>,
    )
    await screen.findByText(/Docker unavailable/)
    expect(screen.getByRole('button', { name: 'New instance' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Upload ZIP' })).toBeEnabled()
    fireEvent.click(screen.getByText(/Backups · 1/))
    expect(screen.getByLabelText('Download ZIP')).toBeEnabled()
    expect(screen.getByLabelText('Restore as new instance')).toBeDisabled()
  } finally {
    vi.unstubAllGlobals()
  }
})
