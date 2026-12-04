import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common'

import type { Prisma } from '@social-medea/database'
import { z } from 'zod'

import {
  DEVELOPMENT_WORKSPACE_ID as workspaceId,
  DEVELOPMENT_USER_ID as userId,
} from '../common/context/development.guard'

export const serviceListSchema = z.strictObject({
  includeArchived: z.enum(['true', 'false'])
    .default('false')
    .transform(value => value === 'true'),
})

export async function lockServiceWorkspace(
  tx: Prisma.TransactionClient
) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM workspaces
    WHERE id = ${workspaceId}
      AND "isActive" = true
    FOR UPDATE
  `

  if (!rows.length) {
    throw new NotFoundException({
      code: 'NOT_FOUND',
      message: 'Active workspace could not be found.',
    })
  }
}

export function ensureEditable(record: {
  archivedAt: Date | null
}) {
  if (record.archivedAt) {
    throw new ConflictException({
      code: 'RESOURCE_ARCHIVED',
      message: 'Restore this record before editing.',
    })
  }
}

export function archiveData(archived: boolean) {
  return {
    archivedAt: archived ? new Date() : null,
    archivedBy: archived ? userId : null,
    updatedBy: userId,
  }
}
