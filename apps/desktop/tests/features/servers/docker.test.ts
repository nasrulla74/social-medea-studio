import { beforeEach, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import { dockerRequest } from '../../../electron/servers/docker'
import { registerManagedServerIPC } from '../../../electron/servers/server-ipc'

const mocks = vi.hoisted(() => ({
  handle: vi.fn(),
  confirm: vi.fn(),
  scope: vi.fn(),
  storage: vi.fn(),
  connect: vi.fn(),
  command: vi.fn(),
}))
vi.mock('electron', () => ({
  app: { on: vi.fn() },
  dialog: { showMessageBox: mocks.confirm },
  ipcMain: { handle: mocks.handle },
}))
vi.mock('../../../electron/auth/session-manager', () => ({ getServerManagementScope: mocks.scope }))
vi.mock('../../../electron/servers/server-storage', () => ({ withServerStorage: mocks.storage }))
vi.mock('node:module', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:module')>()
  const { EventEmitter } = await import('node:events')
  return {
    ...original,
    createRequire: () => () => ({
      Client: class extends EventEmitter {
        connect(options: { hostVerifier: (hash: string) => boolean }) {
          this.emit(options.hostVerifier(mocks.connect(options)) ? 'ready' : 'close')
        }
        exec = mocks.command
        end = vi.fn()
        destroy = vi.fn()
      },
    }),
  }
})

const id = 'a'.repeat(64)
const serverId = '12345678-1234-4123-8123-123456789abc'
const hash = '12'.repeat(32)
const server = {
  id: serverId,
  name: 'Demo',
  scope: 'local',
  host: 'demo.invalid',
  port: 22,
  username: 'demo',
  authType: 'password',
  fingerprint: 'SHA256:' + Buffer.from(hash, 'hex').toString('base64').slice(0, 43),
  secret: { password: 'private' },
}
function call(body: unknown, trusted = true, name = 'docker') {
  const handler = mocks.handle.mock.calls.find(([channel]) => channel === 'managed-servers:' + name)![1]
  return handler({ trusted }, 'workspace', body)
}
function reply(output: string, code = 0, stderr = '') {
  mocks.command.mockImplementationOnce((_command, callback) => {
    const stream = Object.assign(new EventEmitter(), { stderr: new EventEmitter(), end: vi.fn() })
    callback(null, stream)
    stream.emit('data', Buffer.from(output))
    stream.stderr.emit('data', Buffer.from(stderr))
    stream.emit('close', code)
  })
}
beforeEach(() => {
  vi.resetAllMocks()
  mocks.connect.mockReturnValue(hash)
  mocks.confirm.mockResolvedValue({ response: 1 })
  mocks.scope.mockResolvedValue({ key: 'local', revision: 1 })
  mocks.storage.mockImplementation(async (fn) => (await fn([server])).value)
  registerManagedServerIPC((event) => 'trusted' in event && event.trusted === true)
})

it.each([
  null,
  {},
  { op: 'rm', id },
  { op: 'prune' },
  { op: 'start', id: id + ';whoami' },
  { op: 'stop', id: '--help' },
  { op: 'inspect', id, format: 'Env' },
  { op: 'images', command: 'ls' },
  { op: 'logs', id, lines: 0 },
  { op: 'logs', id, lines: 1001 },
  { op: 'logs', id, lines: 1.1 },
  { op: 'logs', id, lines: '2' },
  { op: 'images', serverId: 'bad' },
])('rejects malformed or unlisted request %j', (body) => {
  expect(() => dockerRequest({ serverId, ...body })).toThrow('Invalid Docker')
})
it('blocks untrusted senders, unauthorized users and foreign records before connecting', async () => {
  const body = { serverId, op: 'containers' }
  await expect(call(body, false)).rejects.toThrow('Unauthorized')
  mocks.scope.mockRejectedValueOnce(new Error('owner or administrator'))
  await expect(call(body)).rejects.toThrow('owner')
  mocks.scope.mockResolvedValueOnce({ key: 'other', revision: 1 })
  await expect(call(body)).rejects.toThrow('not found')
  expect(mocks.connect).not.toHaveBeenCalled()
})
it('checks the stored fingerprint before commands for both Docker and R1', async () => {
  mocks.connect.mockReturnValue('ff'.repeat(32))
  await expect(call({ serverId, op: 'restart', id })).rejects.toThrow('fingerprint')
  await expect(call(serverId, true, 'metrics')).rejects.toThrow('fingerprint')
  expect(mocks.command).not.toHaveBeenCalled()
})
it('supports cancellation and rechecks session changes before writing', async () => {
  const body = { serverId, op: 'start', id }
  mocks.confirm.mockResolvedValueOnce({ response: 0 })
  expect(await call(body)).toEqual({ canceled: true })
  expect(mocks.connect).not.toHaveBeenCalled()
  const scope = { key: 'local', revision: 1 }
  mocks.scope
    .mockResolvedValueOnce(scope)
    .mockResolvedValueOnce(scope)
    .mockResolvedValueOnce({ ...scope, revision: 2 })
  await expect(call(body)).rejects.toThrow('workspace changed')
  expect(mocks.command).not.toHaveBeenCalled()
})
it.each(['start', 'stop', 'restart'])(
  'executes only the confirmed %s against a fake channel',
  async (op) => {
    reply(id)
    expect(await call({ serverId, op, id })).toEqual({ canceled: false })
    expect(mocks.confirm).toHaveBeenCalledOnce()
    expect(mocks.command.mock.calls[0][0]).toBe(
      'timeout -k 2s 20s docker --host unix:///var/run/docker.sock container ' + op + ' ' + id,
    )
  },
)
it('joins running stats by full ID and retains stopped containers and Compose labels', async () => {
  reply('Docker version 27')
  reply('27.2')
  reply(
    [
      ['web', 'running', 'image', 'Up', '', 'project', 'web', id],
      ['job', 'exited', 'job', 'Exited', '', '', '', 'b'.repeat(64)],
    ]
      .map((row) => JSON.stringify(row))
      .join('\n'),
  )
  reply(JSON.stringify([id, '4%', '5MiB / 1GiB']))
  const result = await call({ serverId, op: 'containers' })
  expect(result.rows).toMatchObject([
    { CPU: '4%', Project: 'project', Service: 'web' },
    { State: 'exited' },
  ])
  expect(JSON.stringify(result)).not.toContain('private')
})
it('limits inspect fields and combines stdout and stderr logs', async () => {
  reply(JSON.stringify(['/web', 'img', 'running', '', '', '', 0, 1, 'always', 'bridge', {}, id]))
  expect((await call({ serverId, op: 'inspect', id })).details.ID).toBe(id)
  expect(mocks.command.mock.calls[0][0]).not.toMatch(/Env|Cmd|Labels/)
  reply('first\n', 0, 'second')
  expect(await call({ serverId, op: 'logs', id, lines: 10 })).toEqual({ logs: 'first\nsecond' })
  expect(mocks.command.mock.calls[1][0]).toContain('logs --tail 10 ' + id)
})
it('bounds both output streams, handles timeout and suppresses daemon error text', async () => {
  const body = { serverId, op: 'logs', id, lines: 1 }
  reply('x', 0, 'y'.repeat(1024 * 1024))
  await expect(call(body)).rejects.toThrow('1 MiB')
  reply('', 124)
  await expect(call(body)).rejects.toThrow('timed out')
  reply('', 127)
  expect((await call({ serverId, op: 'images' })).warning).toContain('CLI unavailable')
  reply('Docker version 27')
  reply('', 1, 'permission denied private')
  expect((await call({ serverId, op: 'networks' })).warning).toBe('Docker socket access denied.')
})
