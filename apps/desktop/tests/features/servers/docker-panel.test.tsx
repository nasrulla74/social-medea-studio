import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { DockerPanel } from '@/features/servers/DockerPanel'
import type { DockerRequest, ManagedServer } from '@/features/servers/types'

it('groups and filters containers, inspects and refreshes limited logs, and switches directories', async () => {
  const server: ManagedServer = {
    id: 'test',
    host: 'demo.invalid',
    port: 22,
    name: 'Demo',
    username: 'owner',
    authType: 'key',
    createdAt: '',
    updatedAt: '',
    fingerprint: '',
  }
  let state = 'running'
  const docker = vi.fn(async (_workspace: string, req: DockerRequest) => {
    switch (req.op) {
      case 'containers':
        return {
          rows: [
            { Name: 'app', Project: 'studio', Service: 'web', State: state, ID: 'a' },
            { Name: 'old', State: 'exited', ID: 'b' },
          ],
        }
      case 'stop':
        state = 'exited'
        return { canceled: false }
      case 'inspect':
        return { details: { Policy: 'always' } }
      case 'logs':
        return { logs: 'limit ' + req.lines }
      case 'images':
        return { rows: [{ Repository: 'studio-api', Tag: 'old', ID: 'sha256:' + 'a'.repeat(64) }] }
      case 'removeImage':
        return { canceled: false }
      case 'volumes':
        return { rows: [{ Name: 'archive', Driver: 'local' }] }
      default:
        return {}
    }
  })
  vi.stubGlobal('desktopManagedServers', { docker })
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DockerPanel workspaceId="demo" server={server} />
      </QueryClientProvider>,
    )
    await screen.findByText('studio / web')
    fireEvent.change(screen.getByLabelText('Filter by State'), { target: { value: 'running' } })
    expect(screen.queryByText('old')).toBeNull()
    fireEvent.click(screen.getByText('app'))
    await screen.findByText('always')
    fireEvent.click(screen.getByText('Logs'))
    await screen.findByText('limit 100')
    fireEvent.change(screen.getByLabelText('Log line limit'), { target: { value: '250' } })
    await screen.findByText('limit 250')
    fireEvent.click(screen.getByLabelText('Stop container'))
    await screen.findByText('app · stop completed.')
    expect(screen.queryByText('app')).toBeNull()
    fireEvent.click(screen.getByText('Volumes'))
    await screen.findByText('archive')
    fireEvent.click(screen.getByText('Images'))
    fireEvent.click(await screen.findByLabelText('Delete image studio-api:old'))
    await screen.findByText('studio-api:old · image deleted')
    expect(docker).toHaveBeenCalledWith('demo', {
      serverId: server.id, op: 'removeImage', name: 'studio-api:old', id: 'sha256:' + 'a'.repeat(64),
    })
    expect(screen.queryByText('limit 250')).toBeNull()
  } finally {
    vi.unstubAllGlobals()
  }
})
