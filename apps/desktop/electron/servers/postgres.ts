import { dialog } from 'electron'
import { z } from 'zod'
import type { Client } from 'ssh2'
import { databases, type PgRequest, type PgResult } from '../../src/features/servers/postgres'
import { execute, transfer } from './odoo'
import worker from './odoo-worker.py?raw'
import pg from './postgres-worker.py?raw'

const program =
  worker + '\n' + pg + '\nimport types\ndispatch=postgres_handler(types.SimpleNamespace(**globals()))\n'
const messages = {
  create: 'Create a private PostgreSQL database and initial owner login',
  settings: 'Apply PostgreSQL settings and restart the database',
  suspend: 'Disable login and terminate active sessions',
  access:
    'Update database access and disconnect sessions. Downgrading an owner transfers owned objects to the shared database owner. Continue',
  restore: 'Restore a trusted dump to a new private development database with all its sensitive data',
  schedule: 'Change scheduled backups and local scheduled dump retention',
  storage: 'Change Cloudflare R2 storage for sensitive database dumps',
  mirror: 'Upload this dump to the configured R2 bucket',
  backup: 'Create a private PostgreSQL dump on this server',
}
export async function choosePg(request: PgRequest, host: string) {
  if (request.op === 'list') return {}
  if (request.op === 'download') {
    const result = await dialog.showSaveDialog({
      title: 'Save sensitive PostgreSQL dump',
      defaultPath: request.backupId + '.dump',
    })
    return result.canceled || !result.filePath ? null : { file: result.filePath }
  }
  const result = await dialog.showMessageBox({
    type: 'warning',
    title: 'Managed Database',
    message: messages[request.op] + '?',
    detail: [
      host,
      request.op === 'create'
        ? request.environment + ' · ' + request.name + ' · PostgreSQL ' + request.version
        : request.id,
      'username' in request && request.username,
      request.op === 'access' && request.access,
      request.op === 'restore' && request.name + ' · ' + request.backupId,
      request.op === 'schedule' && JSON.stringify(request.settings),
      request.op === 'storage' && (request.settings?.bucket ?? 'Disconnect R2'),
      request.op === 'settings' && JSON.stringify(request.settings),
    ]
      .filter(Boolean)
      .join('\n'),
    buttons: ['Cancel', 'Confirm'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  })
  return result.response === 1 ? {} : null
}
export async function runPg(
  client: Client,
  request: PgRequest,
  file: string | undefined,
  authorize: () => Promise<void>,
): Promise<PgResult> {
  await authorize()
  const response = await execute(
    client,
    request.op === 'schedule' && request.settings ? { ...request, source: program } : request,
    program,
  )
  if (request.op === 'list') return { databases: databases.parse(response) }
  if (request.op === 'download') {
    const meta = z
      .strictObject({
        id: z.uuid(),
        created: z.string().max(40),
        size: z.int().positive(),
        sha256: z.string().regex(/^[0-9a-f]{64}$/),
      })
      .parse(response)
    if (!file || meta.id !== request.backupId) throw new Error('Invalid database backup.')
    await authorize()
    await transfer(
      client,
      file,
      '/var/lib/social-medea/postgres/' + request.id + '/backups/' + meta.id + '.dump',
      meta.size,
      false,
      meta.sha256,
    )
    return {}
  }
  return z.strictObject({ id: z.uuid() }).parse(response)
}
