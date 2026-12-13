import { createCipheriv, createDecipheriv, randomBytes, randomUUID, scrypt } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { dialog } from 'electron'
import { z } from 'zod'
import { serverVaultRequest } from '../auth/session-manager'
import { withServerStorage, type StoredServer } from './server-storage'
import { validateFingerprint, validateServer } from './server-validation'

import { mergeVault } from './vault-sync'

let active: { scope: string; timer?: ReturnType<typeof setTimeout>; status: string } | undefined
export function stopSync() {
  clearTimeout(active?.timer)
  active = undefined
}
const request = z.union([
  z.strictObject({ action: z.enum(['status', 'stop']), passphrase: z.literal('') }),
  z.strictObject({
    action: z.enum(['export', 'import', 'publish', 'restore', 'sync']),
    passphrase: z.string().min(16).max(256),
  }),
])
const envelope = z
  .string()
  .max(90000)
  .regex(/^sms1\.[A-Za-z0-9_-]{64,}$/)
const cloud = z.strictObject({ revision: z.int().positive(), ciphertext: envelope }).nullable()
const records = z
  .array(
    z.strictObject({
      name: z.string(),
      host: z.string(),
      port: z.int(),
      username: z.string(),
      authType: z.enum(['key', 'password']),
      fingerprint: z.string(),
      secret: z.union([
        z.strictObject({ password: z.string().min(1).max(4096) }),
        z.strictObject({
          privateKey: z.string().min(1).max(65536),
          passphrase: z.string().max(4096).optional(),
        }),
      ]),
    }),
  )
  .min(1)
  .max(250)
function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 32, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  )
}
export async function sealServers(rows: StoredServer[], password: string, context: string) {
  if (!rows.length) throw new Error('No saved connections to transfer.')
  const payload = records.parse(
    rows.map((row) => ({
      ...validateServer(row),
      fingerprint: validateFingerprint(row.fingerprint),
      secret: row.secret,
    })),
  )
  const salt = randomBytes(16),
    iv = randomBytes(12)
  const key = await derive(password, salt)
  try {
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    cipher.setAAD(Buffer.from(context))
    const data = Buffer.concat([cipher.update(JSON.stringify(payload)), cipher.final()])
    const value = 'sms1.' + Buffer.concat([salt, iv, cipher.getAuthTag(), data]).toString('base64url')
    if (!envelope.safeParse(value).success) throw new Error('Encrypted list exceeds 90 KB.')
    return value
  } finally {
    key.fill(0)
  }
}
export async function openServers(value: string, password: string, context: string) {
  const data = Buffer.from(envelope.parse(value).slice(5), 'base64url')
  const key = await derive(password, data.subarray(0, 16))
  try {
    const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(16, 28))
    cipher.setAAD(Buffer.from(context))
    cipher.setAuthTag(data.subarray(28, 44))
    const decoded = Buffer.concat([cipher.update(data.subarray(44)), cipher.final()])
    return records.parse(JSON.parse(decoded.toString('utf8'))).map((row) => {
      if ((row.authType === 'key') !== 'privateKey' in row.secret) throw Error()
      return {
        ...validateServer(row),
        fingerprint: validateFingerprint(row.fingerprint),
        secret: row.secret,
      }
    })
  } catch {
    throw new Error('Incorrect vault passphrase or damaged backup.')
  } finally {
    key.fill(0)
  }
}

export async function transferServers(
  workspaceId: string,
  scope: string,
  raw: unknown,
  verify: () => Promise<void>,
) {
  const parsed = request.safeParse(raw)
  if (!parsed.success) throw new Error('Use a vault passphrase of 16–256 characters.')
  const { action, passphrase } = parsed.data
  if (action === 'status') return active?.scope === scope ? active.status : ''
  if (action === 'stop') {
    stopSync()
    return 'Sync off.'
  }
  if (action === 'sync') stopSync()
  else if (active?.timer && action !== 'export')
    throw Error('Turn off sync before transferring connections.')
  const remote = action === 'sync' || action === 'restore' || action === 'publish'
  const context = remote ? 'account:' + scope : 'studio-transfer-v1'
  const canceled = 'Transfer canceled.'
  async function confirm(message: string, detail: string) {
    const result = await dialog.showMessageBox({
      type: 'warning',
      title: 'Encrypted server connections',
      message,
      detail,
      buttons: ['Cancel', 'Continue'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    })
    return result.response === 1
  }
  async function account(body?: { revision: number; ciphertext: string }) {
    await verify()
    const reply = await serverVaultRequest(workspaceId, body)
    if (reply.status === 409)
      throw new Error('Server backup changed on another device. Restore the latest copy first.')
    if (reply.status !== 200 && reply.status !== 201)
      throw new Error('Server backup unavailable. Confirm the production API and workspace.')
    return z.object({ data: z.unknown() }).parse(reply.body).data
  }
  if (action === 'sync') {
    if (
      !(await confirm(
        'Enable automatic encrypted sync for this session?',
        'Upload local connections, including SSH credentials, to this account. You will be asked before importing new or changed connections. Deletions and conflicts pause sync.',
      ))
    )
      return canceled
    const session: NonNullable<typeof active> = { scope, status: 'Sync starting…' }
    active = session
    let baseline: ReturnType<typeof mergeVault>['baseline'] = []
    function check() {
      if (active !== session) throw Error('Sync stopped.')
    }
    async function sync() {
      try {
        const entry = cloud.parse(await account())
        const remoteRows = entry ? await openServers(entry.ciphertext, passphrase, context) : []
        check()
        baseline = await withServerStorage(async (all) => {
          check()
          const merged = mergeVault(
            scope,
            all.filter((s) => s.scope === scope),
            remoteRows,
            baseline,
          )
          if (!merged.rows.length) throw Error('Save a connection on one device first.')
          if (
            merged.incoming.length &&
            !(await confirm(
              'Accept these SSH connections from your account?',
              merged.incoming
                .map((s) => s.username + '@' + s.host + ':' + s.port + ' · ' + s.fingerprint)
                .join('\n'),
            ))
          )
            throw Error('Import declined.')
          check()
          if (merged.upload) {
            const ciphertext = await sealServers(merged.rows, passphrase, context)
            check()
            await account({ revision: entry?.revision ?? 0, ciphertext })
          }
          await verify()
          check()
          return {
            value: merged.baseline,
            next: merged.incoming.length
              ? [...all.filter((s) => s.scope !== scope), ...merged.rows]
              : undefined,
          }
        })
        check()
        session.status = 'Synced · ' + new Date().toLocaleTimeString()
        session.timer = setTimeout(() => void sync(), 60000)
      } catch (e) {
        session.timer = undefined
        session.status = 'Sync paused · ' + (e instanceof Error ? e.message : 'Check account access.')
      }
    }
    await sync()
    return session.status
  }
  if (action === 'export' || action === 'publish') {
    const rows = await withServerStorage(async (all) => ({
      value: all.filter((row) => row.scope === scope),
    }))
    if (!rows.length) throw new Error('No saved servers in this workspace.')
    const existing = remote ? cloud.parse(await account()) : null
    if (existing) await openServers(existing.ciphertext, passphrase, context)
    if (
      !(await confirm(
        remote
          ? 'Save an encrypted copy to your current API account?'
          : 'Export encrypted SSH credentials to a file?',
        rows.length +
          ' connections including passwords, private keys and pinned fingerprints. ' +
          (existing ? 'This replaces your previous cloud backup. ' : '') +
          'Use a unique passphrase and store it separately.',
      ))
    )
      return canceled
    const ciphertext = await sealServers(rows, passphrase, context)
    if (remote) {
      await account({ revision: existing?.revision ?? 0, ciphertext })
      return 'Encrypted server list saved to your account.'
    }
    const dest = await dialog.showSaveDialog({
      title: 'Save encrypted server list',
      defaultPath: 'studio-servers.smsvault',
    })
    if (dest.canceled || !dest.filePath) return canceled
    await verify()
    await fs.writeFile(dest.filePath, ciphertext, { flag: 'wx', mode: 0o600 })
    return 'Encrypted transfer saved. Sign into production and import the file.'
  }
  let value: string
  if (remote) {
    const entry = cloud.parse(await account())
    if (!entry) throw new Error('No encrypted server backup for this account and workspace.')
    value = entry.ciphertext
  } else {
    const choice = await dialog.showOpenDialog({
      title: 'Import trusted encrypted server list',
      properties: ['openFile'],
    })
    if (choice.canceled || choice.filePaths.length !== 1) return canceled
    const stat = await fs.lstat(choice.filePaths[0])
    if (!stat.isFile() || stat.size > 90000) throw new Error('Invalid server backup file.')
    value = await fs.readFile(choice.filePaths[0], 'utf8')
  }
  const rows = await openServers(value, passphrase, context)
  if (
    !(await confirm(
      'Add these connections to the current workspace?',
      rows.map((r) => r.username + '@' + r.host + ':' + r.port + ' · ' + r.fingerprint).join('\n') +
        '\nExisting connections are skipped. Only import your own trusted backups.',
    ))
  )
    return canceled
  await verify()
  return withServerStorage(async (all) => {
    const next = [...all]
    for (const row of rows) {
      if (
        next.some(
          (s) =>
            s.scope === scope &&
            s.host === row.host &&
            s.port === row.port &&
            s.username === row.username,
        )
      )
        continue
      const now = new Date().toISOString()
      next.push({ ...row, id: randomUUID(), scope, createdAt: now, updatedAt: now })
    }
    return {
      next,
      value:
        'Added ' + (next.length - all.length) + ' connections. Existing connections were preserved.',
    }
  })
}
