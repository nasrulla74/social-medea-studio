import {
  Injectable,
  Inject,
  ConflictException,
} from '@nestjs/common'

import type { Prisma } from '@social-medea/database'

import { DatabaseService } from '../database/database.service'
import { ClientsRepository } from './clients.repository'

import { getWorkspaceId, getUserId } from '../common/context/workspace-context'

import { validate } from '../common/validation/validate'

import {
  updateClientStatusSchema,
  archiveClientSchema,
  restoreClientSchema,
} from '../common/validation/client-lifecycle.schema'

@Injectable()
export class ClientsLifecycleService {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,

    @Inject(ClientsRepository)
    private readonly clients: ClientsRepository
  ) {}

  private async disablePublishing(
    tx: Prisma.TransactionClient,
    clientId: string
  ) {
    await tx.socialAccount.updateMany({
      where: {
        workspaceId: getWorkspaceId(),
        clientId,
        publishingEnabled: true,
      },

      data: {
        publishingEnabled: false,
        updatedBy: getUserId(),
      },
    })
  }

  async updateStatus(id: string, input: unknown) {
    const request = validate(
      updateClientStatusSchema,
      input
    )

    return this.database.$transaction(async tx => {
      await this.clients.find(id, tx)

      const result = await tx.client.updateMany({
        where: {
          workspaceId: getWorkspaceId(),
          id,
          archivedAt: null,
        },

        data: {
          status: request.status,
          updatedBy: getUserId(),
        },
      })

      if (!result.count) {
        throw new ConflictException({
          code: 'RESOURCE_ARCHIVED',
          message: 'Restore this client before editing.',
        })
      }

      if (request.status !== 'active') {
        await this.disablePublishing(tx, id)
      }

      return this.clients.find(id, tx)
    })
  }

  async archive(id: string, input: unknown) {
    validate(archiveClientSchema, input ?? {})

    return this.database.$transaction(async tx => {
      await this.clients.find(id, tx)

      await tx.client.updateMany({
        where: {
          workspaceId: getWorkspaceId(),
          id,
          archivedAt: null,
        },

        data: {
          status: 'archived',
          archivedAt: new Date(),
          archivedBy: getUserId(),
          updatedBy: getUserId(),
        },
      })

      await this.disablePublishing(tx, id)

      return this.clients.find(id, tx)
    })
  }

  async restore(id: string, input: unknown) {
    const request = validate(
      restoreClientSchema,
      input
    )

    return this.database.$transaction(async tx => {
      await this.clients.find(id, tx)

      const result = await tx.client.updateMany({
        where: {
          workspaceId: getWorkspaceId(),
          id,
          status: 'archived',
        },

        data: {
          status: request.status,
          archivedAt: null,
          archivedBy: null,
          updatedBy: getUserId(),
        },
      })

      if (!result.count) {
        throw new ConflictException({
          code: 'INVALID_STATUS_TRANSITION',
          message: 'Only archived clients can be restored.',
        })
      }

      return this.clients.find(id, tx)
    })
  }
}
