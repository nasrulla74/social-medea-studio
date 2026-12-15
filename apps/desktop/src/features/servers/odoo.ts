import { z } from 'zod'

const serverId = z.uuid()
const id = z.uuid()
const name = z
  .string()
  .trim()
  .min(2)
  .max(60)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9 ._-]+$/)
const version = z.enum(['16.0', '17.0', '18.0', '19.0', '20.0'])
export const domain = z
  .string()
  .trim()
  .toLowerCase()
  .max(253)
  .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/)
const settings = z.strictObject({
  workers: z.int().min(0).max(32),
  cron: z.int().min(0).max(8),
  timeout: z.int().min(30).max(3600),
  log: z.enum(['warn', 'info', 'error', 'debug']),
})
const slot = z.strictObject({
  day: z.enum(['daily', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
})
export const scheduleSettings = slot.extend({
  additional: z.array(slot).max(23).optional(),
  keep: z.int().min(1).max(90),
})
export const bucket = z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/)
export const storage = z.strictObject({
  bucket,
  account: z.string().regex(/^[a-f0-9]{32}$/),
  access: z.string().regex(/^[a-zA-Z0-9]{16,64}$/),
  secret: z.string().regex(/^[a-zA-Z0-9+/=_-]{32,128}$/),
})
export const details = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('logs'), logs: z.string().max(100000) }),
  z.strictObject({ kind: z.literal('addons'), addons: z.array(z.string().max(1024)).max(10000) }),
  z.strictObject({
    kind: z.literal('options'),
    options: z
      .array(
        z.strictObject({
          name: z.string().max(80),
          value: z.string().max(2048),
          editable: z.boolean(),
          explicit: z.boolean(),
          choices: z.array(z.string().max(40)),
        }),
      )
      .max(1000),
  }),
])
export type Details = z.infer<typeof details>
const confirm = z.string().regex(/^[a-f0-9]{8}$/)
export const odooRequest = z
  .discriminatedUnion('op', [
    z.strictObject({ serverId, op: z.literal('list') }),
    z.strictObject({ serverId, id, op: z.literal('open') }),
    z.strictObject({ serverId, id, op: z.literal('rename'), name }),
    z.strictObject({ serverId, id, op: z.literal('addons') }),
    z.strictObject({ serverId, id, op: z.literal('options') }),
    z.strictObject({ serverId, id, op: z.literal('logs'), lines: z.int().min(1).max(1000) }),
    z.strictObject({
      serverId,
      id,
      op: z.literal('master'),
      password: z
        .string()
        .min(14)
        .max(256)
        .regex(/^[^\r\n\0]+$/),
    }),
    z.strictObject({ serverId, id, op: z.literal('storage'), settings: storage.nullable() }),
    z.strictObject({ serverId, id, op: z.literal('mirror'), backupId: id }),
    z.strictObject({
      serverId,
      id,
      op: z.literal('applyOptions'),
      changes: z
        .record(
          z.string().regex(/^[a-z][a-z0-9_]{0,79}$/),
          z
            .string()
            .max(512)
            .regex(/^[^\r\n\0]*$/),
        )
        .refine((v) => Object.keys(v).length > 0 && Object.keys(v).length <= 128),
    }),
    z.strictObject({ serverId, op: z.literal('schedule'), id, settings: scheduleSettings.nullable() }),
    z.strictObject({ serverId, op: z.literal('repair'), id, backupId: id.nullable() }),
    z.strictObject({ serverId, op: z.literal('deleteInstance'), id, confirm, finalBackup: z.boolean() }),
    z.strictObject({ serverId, op: z.literal('deleteBackup'), id, confirm }),
    z.strictObject({
      serverId,
      op: z.literal('create'),
      name,
      version,
      login: z.email().max(254),
      password: z
        .string()
        .min(14)
        .max(256)
        .regex(/^[^\r\n\0]+$/),
    }),
    z.strictObject({ serverId, op: z.literal('configure'), id, settings }),
    z.strictObject({ serverId, op: z.literal('domain'), id, domain, email: z.email().max(254) }),
    z.strictObject({ serverId, op: z.literal('backup'), id }),
    z.strictObject({ serverId, op: z.literal('upload') }),
    z.strictObject({ serverId, op: z.literal('download'), id }),
    z.strictObject({ serverId, op: z.literal('restore'), id, name }),
    z.strictObject({
      serverId, op: z.literal('upgrade'), id, name,
      source: z.enum(['18.0', '19.0']), target: z.enum(['19.0', '20.0']),
      resultId: id.nullable(),
      official: z.strictObject({
        contract: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{2,79}$/),
        mode: z.enum(['test', 'production']),
        consent: z.literal(true),
      }).optional(),
    }),
  ])
  .refine((v) => v.op !== 'upgrade' || (
    (!v.official || (v.source === '19.0' && v.resultId === null)) &&
    v.resultId !== v.id && v.target === (v.source === '18.0' ? '19.0' : '20.0')
  ), { path: ['target'] })
  .refine((v) => !('confirm' in v) || v.confirm === v.id.slice(0, 8), { path: ['confirm'] })
export const archive = z.strictObject({
  id,
  name: z.string().max(100),
  version,
  created: z.string().max(40),
  size: z
    .int()
    .positive()
    .max(20 * 1024 ** 3),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  addons: z.boolean(),
  instanceId: id.optional(),
  r2: bucket.optional(),
  scheduled: z.boolean().optional(),
})
export const inventory = z.strictObject({
  dockerWarning: z.string().min(1).max(220).optional(),
  instances: z.array(
    z.strictObject({
      id,
      name: z.string().max(100),
      version,
      source: z.enum(['Orbit', 'Studio']),
      state: z.string().max(40),
      port: z.int().min(1).max(65535),
      domain: z.union([domain, z.literal('')]),
      settings: settings.nullable(),
      r2: bucket.nullable().optional(),
      schedule: scheduleSettings
        .extend({
          last: z
            .strictObject({ state: z.enum(['running', 'success', 'failed']), at: z.string().max(40) })
            .optional(),
        })
        .nullable()
        .optional(),
    }),
  ),
  backups: z.array(archive),
  skipped: z.int().nonnegative(),
})
export type OdooRequest = z.infer<typeof odooRequest>
export type OdooInventory = z.infer<typeof inventory>
export type OdooSettings = z.infer<typeof settings>
export type OdooResult = {
  details?: Details
  inventory?: OdooInventory
  canceled?: boolean
  id?: string
}
