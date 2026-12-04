import { z } from 'zod'

import { CLIENT_STATUSES } from '@social-medea/shared-types'

import type {
  UpdateClientStatusRequest,
  ArchiveClientRequest,
  RestoreClientRequest,
} from '@social-medea/shared-types'

export const clientStatusSchema =
  z.enum(CLIENT_STATUSES)

export const editableClientStatusSchema =
  clientStatusSchema.exclude(['archived'])

const reasonSchema = z.string()
  .trim()
  .min(1, 'Reason cannot be empty')
  .max(500, 'Reason cannot exceed 500 characters')
  .optional()

export const updateClientStatusSchema = z.strictObject({
  status: editableClientStatusSchema,
  reason: reasonSchema,
}) satisfies z.ZodType<UpdateClientStatusRequest>

export const archiveClientSchema = z.strictObject({
  reason: reasonSchema,
}) satisfies z.ZodType<ArchiveClientRequest>

export const restoreClientSchema = z.strictObject({
  status: editableClientStatusSchema,
  reason: reasonSchema,
}) satisfies z.ZodType<RestoreClientRequest>
