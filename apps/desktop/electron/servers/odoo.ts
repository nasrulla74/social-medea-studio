import { dialog, shell } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream, promises as fs } from 'node:fs'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { Client, SFTPWrapper } from 'ssh2'
import { z } from 'zod'
import {
  details,
  domain,
  archive,
  inventory,
  type OdooRequest,
  type OdooResult,
} from '../../src/features/servers/odoo'
import worker from './odoo-worker.py?raw'

const root = '/var/lib/social-medea/backups/'
const max = 20 * 1024 ** 3
const descriptions = {
  rename: 'Change the instance display name',
  master: 'Reset the Odoo database master password and restart Odoo',
  storage: 'Update private Cloudflare R2 credentials and refresh any active backup timer',
  mirror: 'Send this sensitive backup to the configured Cloudflare R2 bucket',
  applyOptions: 'Change Odoo options and restart the application',
  deleteInstance:
    'Permanently remove this Studio instance, its database, filestore, addons, configuration, timer and Studio route',
  deleteBackup: 'Permanently delete this remote ZIP and its metadata',
  repair: 'Rediscover addons, restart Odoo and invalidate generated web bundles',
  schedule: 'Change the server backup timer',
  create: 'Install isolated Odoo and PostgreSQL containers',
  backup: 'Stop Odoo temporarily and back up its database, filestore and extra addons',
  configure: 'Apply configuration and restart Odoo',
  domain: 'Publish Odoo over HTTPS, request a Let’s Encrypt certificate and reload Nginx',
  upload: 'Upload a trusted Odoo ZIP to private server storage',
  upgrade: 'Upgrade a trusted standard Odoo backup into a separate private instance',
  restore:
    'Create an isolated instance from this trusted backup. SQL and addons can execute code. Review integrations before use',
}

export async function chooseOperation(request: OdooRequest, host: string) {
  if (
    request.op === 'list' ||
    request.op === 'open' ||
    request.op === 'logs' ||
    request.op === 'addons' ||
    request.op === 'options'
  )
    return {}
  if (request.op === 'download') {
    const choice = await dialog.showSaveDialog({
      title: 'Save sensitive Odoo backup',
      defaultPath: 'odoo-' + request.id + '.zip',
      filters: [{ name: 'ZIP archive', extensions: ['zip'] }],
    })
    return choice.canceled || !choice.filePath ? null : { file: choice.filePath }
  }
  let file: string | undefined
  if (request.op === 'upload') {
    const choice = await dialog.showOpenDialog({
      title: 'Choose trusted Odoo backup',
      properties: ['openFile'],
      filters: [{ name: 'ZIP archive', extensions: ['zip'] }],
    })
    if (choice.canceled || choice.filePaths.length !== 1) return null
    file = choice.filePaths[0]
  }
  const result = await dialog.showMessageBox({
    title: 'Odoo Instances',
    type: 'warning',
    message: descriptions[request.op] + '?',
    detail: [
      host,
      request.op === 'storage' &&
        (request.settings
          ? 'Send future manual and scheduled ZIPs to ' +
            request.settings.bucket +
            ' in account ' +
            request.settings.account +
            '. Credentials are stored on the server.'
          : 'Disable R2 copies. Keep existing objects.'),
      request.op === 'mirror' && request.backupId,
      request.op === 'applyOptions' && Object.keys(request.changes).join(', '),
      request.op === 'deleteInstance' &&
        (request.finalBackup
          ? 'Create a final backup first.'
          : 'WARNING — No final backup will be made.'),
      request.op === 'repair' &&
        request.backupId &&
        'Install executable om_account_asset code from trusted backup ' + request.backupId,
      request.op === 'schedule' &&
        (request.settings
          ? [request.settings, ...(request.settings.additional ?? [])]
              .map((t) => t.day + ' ' + t.time)
              .join(', ') +
            ' UTC · Temporarily stops Odoo. Keep only the latest ' +
            request.settings.keep +
            ' scheduled backups for this instance.'
          : 'Disable scheduled backups.'),
      'id' in request && request.id,
      'name' in request && request.name,
      request.op === 'create' && request.version,
      request.op === 'upgrade' &&
        ('Odoo ' + request.source + ' → ' + request.target + '\n' +
          (request.official
            ? 'Send the full sensitive database and contract code to upgrade.odoo.com for a ' +
              request.official.mode + ' upgrade? Odoo may retain a copy.'
            : request.resultId ? 'Verify and import upgraded ZIP ' + request.resultId :
            'Download OCA OpenUpgrade from GitHub. Run migration on an isolated copy on this host.') +
          '\nNo extra addons. SQL can execute code. Review email, payments and integrations before use.'),
      request.op === 'domain' &&
        request.domain + ' · ' + request.email + ' · Agree to Let’s Encrypt terms',
      file,
    ]
      .filter(Boolean)
      .join('\n'),
    buttons: ['Cancel', 'Confirm'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  })
  return result.response === 1 ? { file } : null
}

// The SSH command is constant. Only a base64 JSON literal is appended to the bundled Python program.
export function execute(client: Client, payload: object, program = worker): Promise<unknown> {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64')
  return new Promise((resolve, reject) => {
    client.exec('python3 -I -', (err, stream) => {
      if (err) return reject(new Error('Unable to launch the Odoo worker.'))
      const chunks: Buffer[] = []
      let total = 0
      const failed = () =>
        reject(new Error('Odoo worker interrupted. Refresh and check server state before retrying.'))
      function accept(chunk: Buffer, output: boolean) {
        total += chunk.length
        if (total > 1024 * 1024) {
          failed()
          stream.destroy()
          return
        }
        if (output) chunks.push(chunk)
      }
      stream.on('data', (b: Buffer) => accept(b, true))
      stream.stderr.on('data', (b: Buffer) => accept(b, false))
      stream.on('error', failed)
      stream.on('close', (code: number) => {
        if (code !== 0) return failed()
        try {
          const data: unknown = JSON.parse(Buffer.concat(chunks).toString())
          const error = z.strictObject({ error: z.string().max(220) }).safeParse(data)
          if (error.success) reject(new Error(error.data.error))
          else resolve(data)
        } catch {
          failed()
        }
      })
      stream.end(program + "\nmain('" + encoded + "')\n")
    })
  })
}

export async function transfer(
  client: Client,
  local: string,
  remote: string,
  size: number,
  upload: boolean,
  expected?: string,
) {
  const sftp = await new Promise<SFTPWrapper>((resolve, reject) =>
    client.sftp((error, value) => (error ? reject(error) : resolve(value))),
  )
  const hash = createHash('sha256')
  let bytes = 0
  const meter = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      bytes += chunk.length
      if (bytes > size) return done(new Error('Transfer too large.'))
      hash.update(chunk)
      done(null, chunk)
    },
  })
  const temp = local + '.' + randomUUID() + '.part'
  try {
    if (upload)
      await pipeline(
        createReadStream(local),
        meter,
        sftp.createWriteStream(remote, { flags: 'wx', mode: 0o600 }),
      )
    else
      await pipeline(
        sftp.createReadStream(remote),
        meter,
        createWriteStream(temp, { flags: 'wx', mode: 0o600 }),
      )
    const digest = hash.digest('hex')
    if (bytes !== size || (expected && digest !== expected)) throw new Error()
    if (!upload) await fs.rename(temp, local)
    return digest
  } catch {
    if (!upload) await fs.unlink(temp).catch(() => undefined)
    else await new Promise<void>((resolve) => sftp.unlink(remote, () => resolve()))
    throw new Error('Backup transfer or checksum verification failed. Check free space and SFTP access.')
  } finally {
    sftp.end()
  }
}

export async function runOdoo(
  client: Client,
  request: OdooRequest,
  file: string | undefined,
  authorize: () => Promise<void>,
): Promise<OdooResult> {
  await authorize()
  if (request.op === 'open') {
    const result = z.strictObject({ domain }).parse(await execute(client, request))
    await authorize()
    await shell.openExternal('https://' + result.domain + '/web')
    return {}
  }
  if (request.op === 'logs' || request.op === 'addons' || request.op === 'options') {
    const response = z.record(z.string(), z.unknown()).parse(await execute(client, request))
    return { details: details.parse({ ...response, kind: request.op }) }
  }
  if (request.op === 'list') return { inventory: inventory.parse(await execute(client, request)) }
  if (request.op === 'download') {
    const meta = archive.parse(await execute(client, request))
    if (!file || meta.id !== request.id) throw new Error('Invalid backup selection.')
    await authorize()
    await transfer(client, file, root + meta.id + '.zip', meta.size, false, meta.sha256)
    return {}
  }
  if (request.op === 'upload') {
    if (!file) throw new Error('Choose a backup.')
    const stat = await fs.lstat(file)
    if (!stat.isFile() || !stat.size || stat.size > max)
      throw new Error('Choose a ZIP file up to 20 GiB.')
    const id = randomUUID()
    z.strictObject({ ready: z.literal(true) }).parse(
      await execute(client, { op: 'prepare', size: stat.size }),
    )
    const sha256 = await transfer(client, file, root + id + '.part', stat.size, true)
    await authorize()
    return z.strictObject({ id: z.uuid() }).parse(await execute(client, { op: 'upload', id, sha256 }))
  }
  const payload =
    (request.op === 'schedule' && request.settings) || request.op === 'storage'
      ? { ...request, source: worker }
      : request
  return z.strictObject({ id: z.uuid() }).parse(await execute(client, payload))
}
