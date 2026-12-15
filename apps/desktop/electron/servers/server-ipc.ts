import { app, dialog, ipcMain } from 'electron'
import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { IpcMainInvokeEvent } from 'electron'
import type { ManagedServer, ServerDraft, ServerMetrics, ServerProbe } from '../../src/features/servers/types'
import { getServerManagementScope, registerSessionReset } from '../auth/session-manager'
import { transferServers, stopSync } from './server-vault'
import { pgRequest } from '../../src/features/servers/postgres'
import { choosePg, runPg } from './postgres'
import type { z } from 'zod'
import { odooRequest } from '../../src/features/servers/odoo'
import { chooseOperation, runOdoo } from './odoo'
import { dockerRequest, runDocker } from './docker'
import { METRICS_SCRIPT } from './server-metrics'
import { withServerStorage, type StoredServer } from './server-storage'
import { validateFingerprint, validateServer, validateServerId } from './server-validation'

// ssh2 is CommonJS. Load it explicitly from Electron's Node main process.
const { Client } = createRequire(import.meta.url)('ssh2') as typeof import('ssh2')

type Scope = { key: string; revision: number }
type Secret = StoredServer['secret']
type TrustedSender = (event: IpcMainInvokeEvent) => boolean
const keySelections = new Map<string,{scope:string;content:string;expires:number;name:string}>()
const activeConnections = new Set<InstanceType<typeof Client>>()
const MAX_OUTPUT = 32768

function publicServer(item: StoredServer): ManagedServer {
  const {id,name,host,port,username,authType,fingerprint,createdAt,updatedAt} = item
  return {id,name,host,port,username,authType,fingerprint,createdAt,updatedAt}
}

function fingerprintLabel(hex: string): string {
  return 'SHA256:' + Buffer.from(hex, 'hex').toString('base64').replace(/=+$/, '')
}

function validateMetrics(input: unknown): ServerMetrics {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Unexpected server metrics response.')
  }
  const m = input as Record<string,unknown>
  for (const k of ['cpuPercent','cores','memoryTotal','memoryUsed','diskTotal','diskUsed','uptimeSeconds']) {
    if (typeof m[k] !== 'number' || !Number.isFinite(m[k]) || m[k] < 0) {
      throw new Error('Server returned invalid metrics.')
    }
  }
  if (typeof m.os !== 'string' || typeof m.hostname !== 'string') {
    throw new Error('Invalid server identification.')
  }
  return m as unknown as ServerMetrics
}

function selectCredentials(input: ServerDraft, stored?: StoredServer, scope?: Scope): Secret {
  if (input.authType === 'password') {
    if (input.password) {
      if (typeof input.password !== 'string' || input.password.length > 4096) {
        throw new Error('SSH password exceeds the allowed length.')
      }
      return {password:input.password}
    }
    if (stored?.authType === 'password' && stored.secret.password) {
      return stored.secret
    }
    throw new Error('Enter the SSH password.')
  }
  if (input.keyToken) {
    if (typeof input.keyToken !== 'string') throw new Error('Invalid private key selection.')
    const selection = keySelections.get(input.keyToken)
    if (!scope || !selection || selection.scope !== scope.key || selection.expires < Date.now()) {
      throw new Error('Select your SSH private key again.')
    }
    if (input.passphrase && (typeof input.passphrase !== 'string' || input.passphrase.length > 4096)) {
      throw new Error('Invalid SSH key passphrase.')
    }
    return {privateKey:selection.content,passphrase:input.passphrase ?? ''}
  }
  if (stored?.authType === 'key' && stored.secret.privateKey) return stored.secret
  throw new Error('Select an SSH private key.')
}

type SSHClient = InstanceType<typeof Client>
type SSHResult<T> = {trusted:false; fingerprint:string} | {trusted:true; fingerprint:string; value:T}

async function probeSSH(
  config: ReturnType<typeof validateServer>,
  secret: Secret,
  expected: string,
): Promise<ServerProbe> {
  const result = await withSSH(config,secret,expected,(client,clientClosed) =>
    new Promise<ServerMetrics>((resolve,reject) => {
      client.exec('python3 -', (err, stream) => {
        if (err) { reject(new Error('Could not launch the read-only Python probe.')); return }
        let output = ''
        let errorOutput = ''
        let total = 0
        stream.on('data', (part: Buffer) => {
          total += part.length
          if (total > MAX_OUTPUT) { reject(new Error('Monitoring response exceeded its size limit.')); return }
          output += part.toString('utf8')
        })
        stream.stderr.on('data', (part: Buffer) => {
          if (errorOutput.length < 2048) errorOutput += part.toString('utf8')
        })
        stream.on('error', () => reject(new Error('SSH metrics stream failed.')))
        stream.on('close', (code: number) => {
          if (clientClosed()) return
          if (code !== 0) {
            reject(new Error('Read-only monitoring requires Python 3 on the Linux server. ' + errorOutput.slice(0,160)))
            return
          }
          try {
            const metrics = validateMetrics(JSON.parse(output))
            resolve(metrics)
          } catch { reject(new Error('Server returned an invalid monitoring response.')) }
        })
        stream.end(METRICS_SCRIPT)
      })
    })
  )
  if (!result.trusted) return result
  return {trusted:true,fingerprint:result.fingerprint,metrics:result.value}
}

function withSSH<T>(
  config: ReturnType<typeof validateServer>,
  secret: Secret,
  expected: string,
  operation: (client: SSHClient, closed: () => boolean) => Promise<T>,
  timeoutMs = 30000,
): Promise<SSHResult<T>> {
  return new Promise((resolve,reject) => {
    const client = new Client()
    activeConnections.add(client)
    let finished = false
    let observed = ''
    const timeout = setTimeout(() => finish(new Error('SSH connection timed out.')), timeoutMs)

    function finish(error?: Error, result?: SSHResult<T>) {
      if (finished) return
      finished = true
      clearTimeout(timeout)
      activeConnections.delete(client)
      client.end()
      client.destroy()
      if (error) reject(error)
      else resolve(result ?? {trusted:false,fingerprint:observed})
    }

    client.on('error', () => {
      if (observed && (!expected || observed !== expected)) {
        finish(undefined,{trusted:false,fingerprint:observed})
      } else finish(new Error('SSH connection failed. Check credentials and network access.'))
    })
    client.on('close', () => {
      if (observed && (!expected || observed !== expected)) {
        finish(undefined,{trusted:false,fingerprint:observed})
      } else if (!finished) finish(new Error('SSH connection closed before the operation completed.'))
    })
    client.on('ready', () => {
      if (finished || !expected || observed !== expected) return finish(new Error('SSH identity not verified.'))
      void operation(client, () => finished).then(
        value => finish(undefined,{trusted:true,fingerprint:observed,value}),
        error => finish(error instanceof Error ? error : new Error('SSH operation failed.')),
      )
    })
    try {
      client.connect({
        host:config.host,
        port:config.port,
        username:config.username,
        ...(secret.password ? {password:secret.password} : {privateKey:secret.privateKey,passphrase:secret.passphrase || undefined}),
        hostHash:'sha256',
        hostVerifier: (hash: string) => {
          observed = fingerprintLabel(hash)
          // Never authenticate before the user approves the host key.
          return Boolean(expected) && observed === expected
        },
        readyTimeout:15000,
        keepaliveInterval:5000,
      })
    } catch { finish(new Error('SSH connection error.')) }
  })
}

async function getScope(workspaceId: unknown): Promise<Scope> {
  return getServerManagementScope(workspaceId)
}

async function verifyScope(workspaceId: unknown, expected: Scope): Promise<void> {
  const current = await getScope(workspaceId)
  if (current.key !== expected.key || current.revision !== expected.revision) {
    throw new Error('Your login or workspace changed. Retry the operation.')
  }
}

async function readOwned(scope:Scope, id: unknown): Promise<StoredServer> {
  const key = validateServerId(id)
  return withServerStorage(async all => {
    const server = all.find(s => s.id === key && s.scope === scope.key)
    if (!server) throw new Error('Server not found for this workspace.')
    return {value:server}
  })
}

export function registerManagedServerIPC(isTrustedSender: TrustedSender): void {
  function register(name:string, fn:(workspaceId:unknown,input:unknown)=>Promise<unknown>): void {
    ipcMain.handle(`managed-servers:${name}`,async (event,workspaceId,input) => {
      if (!isTrustedSender(event)) throw new Error('Unauthorized IPC sender.')
      return fn(workspaceId,input)
    })
  }

  registerSessionReset(stopSync)
  register('vault', async (workspaceId,raw) => {
    if(typeof workspaceId!=='string')throw new Error('Invalid workspace.')
    const scope=await getScope(workspaceId)
    return transferServers(workspaceId,scope.key,raw,()=>verifyScope(workspaceId,scope))
  })

  register('list', async workspaceId => {
    const scope = await getScope(workspaceId)
    const entries = await withServerStorage(async all => ({value:all.filter(s=>s.scope===scope.key).map(publicServer)}))
    await verifyScope(workspaceId,scope)
    return entries
  })

  register('choose-key', async workspaceId => {
    const scope = await getScope(workspaceId)
    const pick = await dialog.showOpenDialog({title:'Select SSH private key',properties:['openFile']})
    if (pick.canceled || pick.filePaths.length !== 1) return null
    const filename = pick.filePaths[0]
    const info = await fs.stat(filename)
    if (!info.isFile() || info.size > 128*1024) throw new Error('Private key must be a file under 128 KB.')
    const content = await fs.readFile(filename,'utf8')
    if (!content.includes('PRIVATE KEY')) throw new Error('Select a private key file, not a .pub key.')
    await verifyScope(workspaceId,scope)
    for (const [token,v] of keySelections) if (v.expires < Date.now()) keySelections.delete(token)
    const token = randomUUID()
    const name = path.basename(filename)
    keySelections.set(token,{scope:scope.key,content,expires:Date.now()+15*60*1000,name})
    return {token,name}
  })

  register('probe', async (workspaceId,raw) => {
    const scope = await getScope(workspaceId)
    const input = raw as ServerDraft
    const config = validateServer(input)
    const stored = input.id ? await readOwned(scope,input.id) : undefined
    const secret = selectCredentials(input,stored,scope)
    const expected = typeof input.fingerprint === 'string' && input.fingerprint ? validateFingerprint(input.fingerprint) : ''
    const result = await probeSSH(config,secret,expected)
    await verifyScope(workspaceId,scope)
    return result
  })

  register('save', async (workspaceId,raw) => {
    const scope = await getScope(workspaceId)
    const input = raw as ServerDraft
    const config = validateServer(input)
    const existing = input.id ? await readOwned(scope,input.id) : undefined
    const secret = selectCredentials(input,existing,scope)
    const fingerprint = validateFingerprint(input.fingerprint)
    // Always prove ownership of the specified host key before saving a credential.
    const checked = await probeSSH(config,secret,fingerprint)
    await verifyScope(workspaceId,scope)
    if (!checked.trusted || checked.fingerprint !== fingerprint) {
      throw new Error('SSH fingerprint did not match. Server was not saved.')
    }
    const now = new Date().toISOString()
    const server: StoredServer = {
      ...config, id:existing?.id ?? randomUUID(), scope:scope.key, secret,
      fingerprint, createdAt:existing?.createdAt ?? now,updatedAt:now,
    }
    const result = await withServerStorage(async all => {
      // Prevent cross-workspace overwrite and concurrent stale edits.
      const match = all.find(s => s.id === server.id)
      if (existing && (!match || match.scope !== scope.key)) throw new Error('Server changed while saving.')
      if (!existing && match) throw new Error('Duplicate server identifier.')
      return {next:[...all.filter(s=>s.id!==server.id),server],value:publicServer(server)}
    })
    if (input.keyToken) keySelections.delete(input.keyToken)
    await verifyScope(workspaceId,scope)
    return result
  })

  function managed<T extends { serverId: string; op: string }, R>(
    channel: string,
    schema: z.ZodType<T>,
    choose: (request: T, host: string) => Promise<{ file?: string } | null>,
    run: (
      client: InstanceType<typeof Client>,
      request: T,
      file: string | undefined,
      authorize: () => Promise<void>,
    ) => Promise<R>,
  ) {
    register(channel, async (workspaceId, raw) => {
      if (typeof workspaceId !== 'string' || !workspaceId || workspaceId.length > 256)
        throw new Error('Invalid workspace.')
      const parsed = schema.safeParse(raw)
      if (!parsed.success) throw new Error('Invalid server request. Check the supplied fields.')
      const request = parsed.data
      const scope = await getScope(workspaceId)
      const stored = await readOwned(scope, request.serverId)
      const config = validateServer(stored)
      const fingerprint = validateFingerprint(stored.fingerprint)
      const selection = await choose(request, config.username + '@' + config.host + ':' + config.port)
      if (!selection) return { canceled: true }
      const authorize = async () => {
        await verifyScope(workspaceId, scope)
        const current = await readOwned(scope, request.serverId)
        if (current.updatedAt !== stored.updatedAt || current.fingerprint !== fingerprint) {
          throw new Error('Server configuration changed. Refresh and retry.')
        }
      }
      if (request.op !== 'list') await authorize()
      const result = await withSSH(
        config,
        stored.secret,
        fingerprint,
        (client, closed) =>
          run(client, request, selection.file, async () => {
            if (request.op !== 'list') await authorize()
            if (closed()) throw new Error('SSH connection expired.')
          }),
        request.op === 'list' ? 60000 : (request.op === 'upgrade' ? 6 : 2) * 60 * 60 * 1000,
      )
      if (!result.trusted) throw new Error('Server fingerprint changed. Connection blocked.')
      await verifyScope(workspaceId, scope)
      return result.value
    })
  }
  managed('odoo', odooRequest, chooseOperation, runOdoo)
  managed('postgres', pgRequest, choosePg, runPg)

  register('docker', async (workspaceId, raw) => {
    if (typeof workspaceId !== 'string' || !workspaceId || workspaceId.length > 256) throw new Error('Invalid workspace.')
    const request = dockerRequest(raw)
    const scope = await getScope(workspaceId)
    const stored = await readOwned(scope,request.serverId)
    const config = validateServer(stored)
    const fingerprint = validateFingerprint(stored.fingerprint)
    const {op} = request
    const authorize = async () => {
      await verifyScope(workspaceId,scope)
      const current = await readOwned(scope,request.serverId)
      if (current.updatedAt !== stored.updatedAt || current.fingerprint !== fingerprint) {
        throw new Error('Server configuration changed. Refresh and retry.')
      }
    }
    if (request.op === 'removeImage') {
      const choice = await dialog.showMessageBox({
        type:'warning', title:'Confirm image deletion', message:'Delete this remote Docker image?',
        detail:config.username + '@' + config.host + ':' + config.port + '\n' + request.name + '\n' + request.id +
          '\nThis removes a local rollback copy. You may need to rebuild or download it again.',
        buttons:['Cancel','Delete image'], defaultId:0, cancelId:0, noLink:true,
      })
      if (choice.response !== 1) return {canceled:true}
      await authorize()
    }
    if (op === 'start' || op === 'stop' || op === 'restart') {
      const verb = op[0].toUpperCase() + op.slice(1)
      const choice = await dialog.showMessageBox({
        type:'warning', title:'Confirm Docker operation', message:verb + ' remote container?',
        detail:config.username + '@' + config.host + ':' + config.port + '\nContainer ' + request.id +
          '\nThis changes remote state and may affect availability.',
        buttons:['Cancel',verb], defaultId:0, cancelId:0, noLink:true,
      })
      if (choice.response !== 1) return {canceled:true}
      await authorize()
    }
    const result = await withSSH(config,stored.secret,fingerprint,(client,closed) =>
      runDocker(client,request,async () => {
        await authorize()
        if (closed()) throw new Error('SSH connection expired.')
      }))
    if (!result.trusted) throw new Error('Server fingerprint changed. Connection blocked.')
    await verifyScope(workspaceId,scope)
    return result.value
  })

  register('metrics', async (workspaceId,id) => {
    const scope = await getScope(workspaceId)
    const stored = await readOwned(scope,id)
    const config = validateServer(stored)
    const result = await probeSSH(config,stored.secret,validateFingerprint(stored.fingerprint))
    await verifyScope(workspaceId,scope)
    if (!result.trusted) throw new Error('Server fingerprint changed. Connection blocked.')
    return result
  })

  register('remove', async (workspaceId,id) => {
    const scope = await getScope(workspaceId)
    const key = validateServerId(id)
    await withServerStorage(async all => {
      const found = all.find(s=>s.id===key && s.scope===scope.key)
      if (!found) throw new Error('Server not found for this workspace.')
      await verifyScope(workspaceId,scope)
      return {next:all.filter(s=>s.id!==key),value:undefined}
    })
  })

  app.on('before-quit',() => {
    for (const c of activeConnections) c.destroy()
    activeConnections.clear()
    keySelections.clear()
  })
}

