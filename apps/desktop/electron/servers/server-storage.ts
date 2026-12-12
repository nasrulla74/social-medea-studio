import { app, safeStorage } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { ManagedServer } from '../../src/features/servers/types'

export interface StoredServer extends ManagedServer {
  scope: string
  secret: { password?: string; privateKey?: string; passphrase?: string }
}

const filename = 'managed-servers.v1.json'
let queue: Promise<void> = Promise.resolve()

function filepath(): string {
  return path.join(app.getPath('userData'), filename)
}

async function requireProtectedStorage(): Promise<void> {
  if (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text') {
    throw new Error('Secure Linux keyring required; basic_text storage is not permitted.')
  }
  if (!await safeStorage.isAsyncEncryptionAvailable()) {
    throw new Error('OS credential encryption is unavailable. Unlock your device keyring.')
  }
}

async function readAll(): Promise<StoredServer[]> {
  await requireProtectedStorage()
  let raw: string
  try {
    raw = await fs.readFile(filepath(), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  const envelope = JSON.parse(raw) as { version?: number; ciphertext?: string }
  if (envelope.version !== 1 || typeof envelope.ciphertext !== 'string') {
    throw new Error('The encrypted servers file is unsupported or damaged.')
  }
  const buffer = Buffer.from(envelope.ciphertext, 'base64')
  const content = await safeStorage.decryptStringAsync(buffer)
  const parsed: unknown = JSON.parse(content.result)
  if (!Array.isArray(parsed)) throw new Error('Invalid encrypted servers data.')
  return parsed as StoredServer[]
}

async function writeAll(servers: StoredServer[]): Promise<void> {
  await requireProtectedStorage()
  const data = await safeStorage.encryptStringAsync(JSON.stringify(servers))
  const dest = filepath()
  const temp = `${dest}.${randomUUID()}.tmp`
  await fs.mkdir(path.dirname(dest), { recursive: true, mode: 0o700 })
  try {
    await fs.writeFile(temp, JSON.stringify({version:1,ciphertext:data.toString('base64')}), {mode:0o600,flag:'wx'})
    // On Windows rename to an existing target may fail. Never delete the last valid file first.
    try { await fs.rename(temp, dest) }
    catch (error) {
      if (process.platform !== 'win32') throw error
      const backup = `${dest}.${randomUUID()}.bak`
      let existed = false
      try { await fs.rename(dest, backup); existed = true }
      catch (original) {
        if ((original as NodeJS.ErrnoException).code !== 'ENOENT') throw original
      }
      try {
        await fs.rename(temp, dest)
        if (existed) await fs.unlink(backup).catch(() => undefined)
      } catch (failure) {
        if (existed) await fs.rename(backup, dest).catch(() => undefined)
        throw failure
      }
    }
  } finally {
    await fs.unlink(temp).catch(() => undefined)
  }
}

export function withServerStorage<T>(fn: (all: StoredServer[]) => Promise<{next?:StoredServer[]; value:T}>): Promise<T> {
  const work = queue.then(async () => {
    const existing = await readAll()
    const result = await fn(existing)
    if (result.next) await writeAll(result.next)
    return result.value
  })
  queue = work.then(() => undefined, () => undefined)
  return work
}


