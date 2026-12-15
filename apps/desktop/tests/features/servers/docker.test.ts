import { beforeEach, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { promises as fs, createReadStream, createWriteStream } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { dockerRequest } from '../../../electron/servers/docker'
import { registerManagedServerIPC } from '../../../electron/servers/server-ipc'

const mocks = vi.hoisted(() => ({
  handle: vi.fn(),
  external: vi.fn(),
  confirm: vi.fn(),
  open: vi.fn(),
  save: vi.fn(),
  sftp: vi.fn(),
  scope: vi.fn(),
  storage: vi.fn(),
  connect: vi.fn(),
  command: vi.fn(),
}))
vi.mock('electron', () => ({
  app: { on: vi.fn() },
  shell: { openExternal: mocks.external },
  dialog: { showMessageBox: mocks.confirm, showOpenDialog: mocks.open, showSaveDialog: mocks.save },
  ipcMain: { handle: mocks.handle },
}))
vi.mock('../../../electron/auth/session-manager', () => ({ getServerManagementScope: mocks.scope, registerSessionReset: vi.fn() }))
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
        sftp = mocks.sftp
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

it('enforces sender, owner scope, confirmation and fingerprint for Odoo operations', async () => {
  const body = { serverId, op: 'backup', id: serverId }
  await expect(call(body, false, 'odoo')).rejects.toThrow('Unauthorized')
  mocks.scope.mockRejectedValueOnce(new Error('owner or administrator'))
  await expect(call(body, true, 'odoo')).rejects.toThrow('owner')
  mocks.confirm.mockResolvedValueOnce({ response: 0 })
  expect(await call(body, true, 'odoo')).toEqual({ canceled: true })
  expect(mocks.connect).not.toHaveBeenCalled()
  mocks.connect.mockReturnValue('ff'.repeat(32))
  await expect(call(body, true, 'odoo')).rejects.toThrow('fingerprint')
  expect(mocks.command).not.toHaveBeenCalled()
})
it('runs the fixed Odoo worker and rejects unexpected response fields', async () => {
  const body = { serverId, op: 'list' }
  reply('{"instances":[],"backups":[],"skipped":0}')
  expect(await call(body, true, 'odoo')).toEqual({
    inventory: { instances: [], backups: [], skipped: 0 },
  })
  expect(mocks.command.mock.calls[0][0]).toBe('python3 -I -')
  reply('{"instances":[],"backups":[],"skipped":0,"secret":"test"}')
  await expect(call(body, true, 'odoo')).rejects.toThrow()
})

it('streams Odoo uploads and verifies downloads before replacing the destination', async () => {
  const dir = await fs.mkdtemp(join(tmpdir(), 'odoo-test-'))
  const file = join(dir, 'backup.zip')
  const remote = join(dir, 'remote.zip')
  const bytes = Buffer.from('test data')
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  try {
    await fs.writeFile(file, bytes)
    mocks.open.mockResolvedValue({ filePaths: [file], canceled: false })
    mocks.save.mockResolvedValue({ filePath: file, canceled: false })
    mocks.sftp.mockImplementation((callback) =>
      callback(null, {
        createReadStream: () => createReadStream(remote),
        createWriteStream: (_path: string, options: object) => createWriteStream(remote, options),
        end: vi.fn(),
      }),
    )
    reply(JSON.stringify({ ready: true }))
    reply(JSON.stringify({ id: serverId }))
    await call({ serverId, op: 'upload' }, true, 'odoo')
    expect(await fs.readFile(remote, 'utf8')).toEqual('test data')
    await fs.writeFile(file, 'preserve me')
    const meta = {
      id: serverId,
      name: 'Test',
      version: '19.0',
      created: '2026-01-01',
      addons: true,
      size: bytes.length,
      sha256,
    }
    reply(JSON.stringify({ ...meta, sha256: 'b'.repeat(64) }))
    const download = { serverId, op: 'download', id: serverId }
    await expect(call(download, true, 'odoo')).rejects.toThrow('checksum')
    expect(await fs.readFile(file, 'utf8')).toBe('preserve me')
    reply(JSON.stringify(meta))
    await call(download, true, 'odoo')
    expect(await fs.readFile(file, 'utf8')).toBe('test data')
    expect((await fs.readdir(dir)).length).toBe(2)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

it('opens only a verified instance HTTPS domain and refuses renderer URLs', async () => {
  const body = { serverId, id: serverId, op: 'open' }
  await expect(call({ ...body, url: 'file:///test' }, true, 'odoo')).rejects.toThrow()
  reply('{"domain":"javascript:bad"}')
  await expect(call(body, true, 'odoo')).rejects.toThrow()
  expect(mocks.external).not.toHaveBeenCalled()
  reply('{"domain":"erp.example.org"}')
  await call(body, true, 'odoo')
  expect(mocks.external).toHaveBeenCalledWith('https://erp.example.org/web')
})
it('protects PostgreSQL IPC with sender, workspace, confirmation and pinned host checks', async () => {
  const body = {
    serverId,
    id: serverId,
    op: 'access',
    username: 'demo',
    access: 'reader',
    password: 'private-db-example-123',
  }
  await expect(call(body, false, 'postgres')).rejects.toThrow('Unauthorized')
  mocks.scope.mockRejectedValueOnce(new Error('owner only'))
  await expect(call(body, true, 'postgres')).rejects.toThrow('owner')
  mocks.confirm.mockResolvedValueOnce({ response: 0 })
  expect(await call(body, true, 'postgres')).toEqual({ canceled: true })
  expect(JSON.stringify(mocks.confirm.mock.calls)).not.toContain(body.password)
  expect(mocks.connect).not.toHaveBeenCalled()
  mocks.connect.mockReturnValue('ff'.repeat(32))
  await expect(call(body, true, 'postgres')).rejects.toThrow('fingerprint')
  expect(mocks.command).not.toHaveBeenCalled()
})
it.each([
  { op: 'access', username: 'admin;drop', access: 'writer' },
  { op: 'access', username: 'demo', access: 'superuser' },
  { op: 'settings', settings: { connections: 0 } },
  { op: 'sql', statement: 'select 1' },
  { op: 'scheduled' },
  { op: 'schedule', settings: null, source: 'malicious' },
  { op: 'schedule', settings: { day: 'daily', time: '25:00', keep: 1 } },
  { op: 'storage', settings: {bucket: 'test', endpoint: 'other'} },
  { op: 'restore', backupId: '../dump', name: 'db', username: 'new', password: 'example-only-12345' },
])('rejects unsafe PostgreSQL requests', async (request) => {
  await expect(call({ ...request, serverId, id: serverId }, true, 'postgres')).rejects.toThrow()
  expect(mocks.connect).not.toHaveBeenCalled()
})
it('limits PostgreSQL inventory to the private typed response', async () => {
  reply('[]')
  expect(await call({ serverId, op: 'list' }, true, 'postgres')).toEqual({ databases: [] })
  expect(mocks.command.mock.calls[0][0]).toBe('python3 -I -')
  reply('[{"password":"private"}]')
  await expect(call({ serverId, op: 'list' }, true, 'postgres')).rejects.toThrow()
})

const removal = {serverId,op:'removeImage',id:'sha256:'+id,name:'social-medea-api:old'}
const oldImage=JSON.stringify(['social-medea-api','old','957MB','yesterday',removal.id])
it('rejects unsafe image identifiers and honors native cancellation',async()=>{
  for(const value of [id,removal.id+';whoami','--force','sha256:123'])expect(()=>dockerRequest({...removal,id:value})).toThrow()
  expect(()=>dockerRequest({...removal,force:true})).toThrow()
  mocks.confirm.mockResolvedValueOnce({response:0})
  expect(await call(removal)).toEqual({canceled:true})
  expect(mocks.connect).not.toHaveBeenCalled()
})
it('protects changed, shared and in-use images including stopped containers',async()=>{
  reply(oldImage.replace('old','new'))
  await expect(call(removal)).rejects.toThrow('changed')
  reply(oldImage+'\n'+oldImage)
  await expect(call(removal)).rejects.toThrow('multiple')
  reply(oldImage)
  reply('container-id')
  await expect(call(removal)).rejects.toThrow('stopped')
  expect(mocks.command.mock.calls.flat().join(' ')).not.toContain('image rm')
})
it('deletes only by full image ID with no parent pruning on a fake channel',async()=>{
  reply(oldImage)
  reply('')
  reply('Deleted')
  await call(removal)
  expect(mocks.confirm).toHaveBeenCalledOnce()
  expect(mocks.command.mock.calls[1][0]).toContain('container ls --all --quiet --filter ancestor='+removal.id)
  expect(mocks.command.mock.calls[2][0]).toBe('timeout -k 2s 20s docker --host unix:///var/run/docker.sock image rm --no-prune '+removal.id)
})
