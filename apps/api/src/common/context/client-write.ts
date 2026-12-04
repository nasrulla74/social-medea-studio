import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common'

import type { Prisma } from '@social-medea/database'

import {
  DEVELOPMENT_WORKSPACE_ID as workspaceId,
} from './development.guard'

export async function lockWritableClient(
  tx: Prisma.TransactionClient,
  clientId: string
) {
  await tx.$queryRaw`
    SELECT id FROM clients
    WHERE id = ${clientId}
      AND "workspaceId" = ${workspaceId}
    FOR UPDATE
  `

  const client = await tx.client.findUnique({
    where: {
      workspaceId_id: {
        workspaceId,
        id: clientId,
      },
    },
  })

  if (!client) {
    throw new NotFoundException({
      code: 'NOT_FOUND',
      message: 'Client could not be found.',
    })
  }

  if (client.archivedAt) {
    throw new ConflictException({
      code: 'RESOURCE_ARCHIVED',
      message: 'Restore this client before making changes.',
    })
  }

  return client
}
