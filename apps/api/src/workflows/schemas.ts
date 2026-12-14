import { z } from 'zod'

const id = z.int().positive(),
  name = z.string().trim().min(1).max(160)
const image = z
  .strictObject({
    name: z
      .string()
      .max(180)
      .regex(/^[^/\\\r\n]+$/),
    mime: z.enum(['image/png', 'image/jpeg']),
    data: z.string().max(6990510).base64(),
  })
  .refine((file) => {
    const data = Buffer.from(file.data, 'base64')
    return (
      data.length <= 5242880 &&
      data.length > 12 &&
      data.subarray(0, file.mime === 'image/png' ? 8 : 3).toString('hex') ===
        (file.mime === 'image/png' ? '89504e470d0a1a0a' : 'ffd8ff')
    )
  })
export const profile = z.strictObject({
  id: z.uuid().optional(),
  revision: id.optional(),
  name,
  origin: z.string().max(256),
  database: name,
  login: name,
  secret: z.string().min(1).max(4096).optional(),
})
export const connection = { connectionId: z.uuid(), connectionRevision: id }
export const scope = z.strictObject({ ...connection, company: id })
export const mapping = scope.extend({ income: id.nullable(), expense: id.nullable() })
export const config = z.strictObject({
  name,
  category: name,
  connectionId: z.uuid(),
  company: id,
  kind: z.enum(['out_invoice', 'in_invoice', 'out_refund', 'in_refund']),
  journal: id,
  account: id,
  partner: id.nullable(),
  paymentJournal: id.nullable(),
  method: id.nullable(),
  aiId: z.uuid().nullable(),
  manualExtraction: z.boolean().optional(),
  outputFormat: z.string().trim().min(1).max(6000).optional(),
  prompt: z.string().max(4000),
  attach: z.boolean(),
})
export const snapshot = config.extend({
  partnerName: z.string(),
  companyName: z.string(),
  journalName: z.string(),
  accountName: z.string(),
})
export const save = z.strictObject({
  id: z.uuid().optional(),
  revision: id.optional(),
  connectionRevision: id,
  config,
})
export const identity = z.strictObject({ id: z.uuid(), revision: id })
export const run = identity.extend({ connectionRevision: id })
export const extract = run.extend({
  automaticId: z.uuid().optional(),
  text: z.string().max(30000),
  bill: image.nullable(),
  slip: image.nullable(),
})
const amount = z.number().positive().max(1e11)
export const posting = run.extend({
  partner: z.union([id, z.string().trim().min(1).max(250)]),
  reference: name,
  date: z.iso.date(),
  due: z.iso.date().nullable(),
  total: amount,
  currency: z.string().min(3).max(10),
  description: z.string().trim().min(1).max(1000),
  lines: z
    .array(
      z.strictObject({
        product: z.string().trim().max(250),
        description: z.string().trim().max(1000),
        quantity: amount,
        unitPrice: z.number().nonnegative().max(1e11),
        account: z.string().max(250),
        journal: z.string().max(250),
        taxes: z.string().max(80),
      }),
    )
    .min(1)
    .max(50)
    .optional(),
  payment: z
    .strictObject({
      amount,
      date: z.iso.date(),
      journal: z.string().max(250).optional(),
      method: z.string().max(250).optional(),
    })
    .nullable(),
  files: z.array(image).max(2),
  receiptNote: z.string().trim().max(30000).optional(),
  note: z.string().max(30000),
})
export type Posting = z.infer<typeof posting>
