import {
  Injectable,
  Inject,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common'

import { Prisma } from '@social-medea/database'

import { DatabaseService } from '../database/database.service'
import { WorkspaceCounterService } from '../database/workspace-counter.service'

import { getWorkspaceId, getUserId } from '../common/context/workspace-context'

import { validate } from '../common/validation/validate'

import {
  createClientSchema,
  updateClientSchema,
} from '../common/validation/client-request.schema'

@Injectable()
export class ClientsRepository {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,

    @Inject(WorkspaceCounterService)
    private readonly counters: WorkspaceCounterService
  ) {}

  async find(
    id: string,
    db: Prisma.TransactionClient = this.database
  ) {
    const client = await db.client.findUnique({
      where: {
        workspaceId_id: {
          workspaceId: getWorkspaceId(),
          id,
        },
      },
    })

    if (!client) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Client could not be found.',
      })
    }

    return client
  }

  private async validateManager(
    db: Prisma.TransactionClient,
    accountManagerId?: string | null
  ) {
    if (!accountManagerId) return

    const manager =
      await db.workspaceMembership.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId: getWorkspaceId(),
            userId: accountManagerId,
          },
        },
        include: { user: true },
      })

    if (!manager?.isActive || !manager.user.isActive) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Invalid account manager.',
      })
    }
  }

  async create(input: unknown) {
    const request = validate(createClientSchema, input)

    const {
      address,
      onboardingDate,
      ...fields
    } = request

    return this.database.$transaction(async tx => {
      await this.validateManager(
        tx,
        fields.accountManagerId
      )

      const code = await this.counters.next(
        getWorkspaceId(),
        'client',
        tx
      )

      return tx.client.create({
        data: {
          ...fields,
          workspaceId: getWorkspaceId(),
          code,
          status: 'lead',

          address: address
            ? { ...address }
            : Prisma.DbNull,

          countryCode: address?.countryCode ?? null,

          onboardingDate: onboardingDate
            ? new Date(onboardingDate)
            : null,

          createdBy: getUserId(),
          updatedBy: getUserId(),
        },
      })
    })
  }

  async update(id: string, input: unknown) {
    const request = validate(updateClientSchema, input)

    const {
      address,
      onboardingDate,
      ...fields
    } = request

    return this.database.$transaction(async tx => {
      const client = await this.find(id, tx)

      if (client.archivedAt) {
        throw new ConflictException({
          code: 'RESOURCE_ARCHIVED',
          message: 'Restore this client before editing.',
        })
      }

      await this.validateManager(
        tx,
        fields.accountManagerId
      )

      return tx.client.update({
        where: {
          workspaceId_id: { workspaceId: getWorkspaceId(), id },
          archivedAt: null,
        },

        data: {
          ...fields,

          ...(address !== undefined
            ? {
                address: address
                  ? { ...address }
                  : Prisma.DbNull,

                countryCode:
                  address?.countryCode ?? null,
              }
            : {}),

          ...(onboardingDate !== undefined
            ? {
                onboardingDate: onboardingDate
                  ? new Date(onboardingDate)
                  : null,
              }
            : {}),

          updatedBy: getUserId(),
        },
      })
    })
  }
}
