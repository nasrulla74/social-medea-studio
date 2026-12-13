import { z } from 'zod'
const serverId = z.uuid()
const id = z.uuid()
const username = z.string().regex(/^[a-z][a-z0-9_]{1,30}$/)
const password = z
  .string()
  .min(16)
  .max(128)
  .regex(/^[\x21-\x7e]+$/)
const access = z.enum(['reader', 'writer', 'owner'])
const settings = z.strictObject({
  connections: z.int().min(10).max(500),
  buffers: z.int().min(16).max(4096),
  timeout: z.int().min(0).max(3600000),
  slow: z.int().min(-1).max(3600000),
})
const identity = {
  name: username,
  environment: z.enum(['development', 'production']),
  version: z.enum(['16', '17']),
}
export const pgRequest = z.discriminatedUnion('op', [
  z.strictObject({ serverId, op: z.literal('list') }),
  z.strictObject({ serverId, op: z.literal('create'), ...identity, username, password }),
  z.strictObject({
    serverId,
    op: z.literal('access'),
    id,
    username,
    access,
    password: password.optional(),
  }),
  z.strictObject({ serverId, op: z.literal('suspend'), id, username }),
  z.strictObject({ serverId, op: z.literal('settings'), id, settings }),
  z.strictObject({ serverId, op: z.literal('backup'), id }),
  z.strictObject({ serverId, op: z.literal('download'), id, backupId: id }),
])
export const databases = z.array(
  z.strictObject({
    id,
    ...identity,
    port: z.int().min(0).max(65535),
    state: z.string().max(40),
    settings,
    users: z.array(z.strictObject({ username, access, enabled: z.boolean() })),
    size: z.int().nonnegative(),
    sessions: z.int().nonnegative(),
    backups: z.array(z.strictObject({ id, created: z.string().max(40), size: z.int().positive() })),
  }),
)
export type PgRequest = z.infer<typeof pgRequest>
export type Database = z.infer<typeof databases>[number]
export type PgResult = { databases?: Database[]; canceled?: boolean; id?: string }
