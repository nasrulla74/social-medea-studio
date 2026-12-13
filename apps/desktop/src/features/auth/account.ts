import { z } from 'zod'
const email = z.email().max(254).toLowerCase()
const password = z.string().min(16).max(256)
const name = z.string().trim().min(2).max(100)
const code = z.string().regex(/^[a-f0-9]{48}$/)
export const role = z.enum(['admin', 'manager', 'member', 'viewer'])
export const operation = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('sessions') }),
  z.strictObject({ op: z.literal('revoke'), id: z.uuid().nullable() }),
  z.strictObject({ op: z.literal('password'), current: z.string().min(1).max(256), password }),
  z.strictObject({ op: z.literal('recovery'), current: z.string().min(1).max(256) }),
  z.strictObject({ op: z.literal('recover'), email, code, password }),
  z.strictObject({ op: z.literal('join'), email, code, password: z.string().min(1).max(256), name }),
])
const workspaceFields = {
  name,
  timezone: z
    .string()
    .max(100)
    .refine((v) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: v })
        return true
      } catch {
        return false
      }
    }),
  currencyCode: z.string().regex(/^[A-Z]{3}$/),
  languageCode: z.string().regex(/^[a-z]{2,3}$/),
}
export const management = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('invite'), email, role }),
  z.strictObject({ op: z.literal('cancel'), id: z.uuid() }),
  z.strictObject({ op: z.literal('member'), id: z.uuid(), role, active: z.boolean() }),
  z.strictObject({ op: z.literal('edit'), ...workspaceFields }),
  z.strictObject({
    op: z.literal('create'),
    ...workspaceFields,
    slug: z
      .string()
      .min(3)
      .max(80)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  }),
])

export const sessionList = z.object({
  sessions: z.array(
    z.object({
      id: z.uuid(),
      deviceName: z.string().nullable(),
      current: z.boolean(),
      lastUsedAt: z.string().nullable(),
      expiresAt: z.string(),
      createdAt: z.string(),
    }),
  ),
})
export const directory = z.object({
  members: z.array(
    z.object({
      user: z.object({ name: z.string(), email, id: z.uuid() }),
      role: z.string(),
      isActive: z.boolean(),
    }),
  ),
  invites: z.array(z.object({ id: z.uuid(), email, role, expiresAt: z.string() })),
})
export const done = z.strictObject({ ok: z.literal(true) })
export const generated = z.strictObject({ code })
