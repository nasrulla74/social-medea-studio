import {
  Injectable,
  Inject,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common'

import { Prisma } from '@social-medea/database'

import {
  createDefaultSocialCapabilities,
} from '@social-medea/shared-types'

import { z } from 'zod'

import { DatabaseService } from '../database/database.service'
import { ClientsRepository } from '../clients/clients.repository'
import { BrandsService } from '../brands/brands.service'

import { getWorkspaceId, getUserId } from '../common/context/workspace-context'

import { lockWritableClient } from '../common/context/client-write'
import { validate } from '../common/validation/validate'
import { socialAccountSchema } from '../common/validation/social-account.schema'
import { mapSocialAccount } from './social-accounts.mapper'

const listSchema = z.strictObject({
  includeArchived: z.enum(['true', 'false'])
    .default('false')
    .transform(value => value === 'true'),
})

@Injectable()
export class SocialAccountsService {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,

    @Inject(ClientsRepository)
    private readonly clients: ClientsRepository,

    @Inject(BrandsService)
    private readonly brands: BrandsService
  ) {}

  private async find(
    clientId: string,
    id: string,
    db: Prisma.TransactionClient = this.database
  ) {
    const account = await db.socialAccount.findFirst({
      where: {
        workspaceId: getWorkspaceId(),
        clientId,
        id,
      },
    })

    if (!account) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Social account could not be found.',
      })
    }

    return account
  }

  async list(clientId: string, input: unknown) {
    const query = validate(listSchema, input)

    await this.clients.find(clientId)

    const records =
      await this.database.socialAccount.findMany({
        where: {
          workspaceId: getWorkspaceId(),
          clientId,

          ...(!query.includeArchived
            ? { archivedAt: null }
            : {}),
        },

        orderBy: [
          { displayName: 'asc' },
          { platform: 'asc' },
          { id: 'asc' },
        ],
      })

    return records.map(mapSocialAccount)
  }

  async get(clientId: string, id: string) {
    return mapSocialAccount(
      await this.find(clientId, id)
    )
  }

  async save(
    clientId: string,
    input: unknown,
    id?: string
  ) {
    const request = validate(
      socialAccountSchema, input
    )

    try {
      return await this.database.$transaction(async tx => {
        const client = await lockWritableClient(
          tx, clientId
        )

        const brand = await this.brands.find(
          clientId,
          request.brandId,
          tx
        )

        if (brand.archivedAt) {
          throw new ConflictException({
            code: 'RESOURCE_ARCHIVED',
            message: 'Restore the associated brand first.',
          })
        }

        const existing = id
          ? await this.find(clientId, id, tx)
          : null

        if (existing?.archivedAt) {
          throw new ConflictException({
            code: 'RESOURCE_ARCHIVED',
            message: 'Restore this account before editing.',
          })
        }

        const identityChanged = Boolean(existing && (
          existing.platform !== request.platform ||
          existing.platformAccountId !== request.platformAccountId ||
          existing.provider !== request.provider ||
          existing.username !== request.username
        ))

        if (
          existing?.connectionStatus === 'connected' &&
          identityChanged
        ) {
          throw new ConflictException({
            code: 'CONFLICT',
            message:
              'Disconnect this account before changing its identity.',
          })
        }

        if (request.platformAccountId) {
          const duplicate =
            await tx.socialAccount.findFirst({
              where: {
                workspaceId: getWorkspaceId(),
                platform: request.platform,
                platformAccountId: request.platformAccountId,

                ...(id
                  ? { id: { not: id } }
                  : {}),
              },

              select: { id: true },
            })

          if (duplicate) {
            throw new ConflictException({
              code: 'CONFLICT',
              message:
                'This platform account ID is already registered.',
            })
          }
        }

        const preserveConnection =
          Boolean(existing && !identityChanged)

        const current = existing
          ? mapSocialAccount(existing)
          : null

        const capabilities =
          preserveConnection && current
            ? current.capabilities
            : createDefaultSocialCapabilities()

        const authorizationValid =
          !existing?.authorizationExpiresAt ||
          existing.authorizationExpiresAt.getTime() > Date.now()

        const publishingAllowed =
          preserveConnection &&
          request.isActive &&
          client.status === 'active' &&
          brand.status === 'active' &&
          existing?.connectionStatus === 'connected' &&
          !existing.requiresReauthorization &&
          authorizationValid &&
          capabilities.canPublish === true

        if (
          request.publishingEnabled &&
          !publishingAllowed
        ) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message:
              'Publishing requires an active client, brand and account with valid authorization and publishing capability.',
          })
        }

        const data = {
          ...request,
          updatedBy: getUserId(),

          ...(!preserveConnection
            ? {
                connectionStatus: 'not_connected' as const,
                connectedAt: null,
                disconnectedAt: null,
                authorizationExpiresAt: null,
                lastVerifiedAt: null,
                lastSuccessfulSyncAt: null,
                requiresReauthorization: false,
                lastErrorCode: null,

                capabilities:
                  capabilities as unknown as Prisma.InputJsonValue,

                stats: Prisma.DbNull,
              }
            : {}),
        }

        const saved = id
          ? await tx.socialAccount.update({
              where: {
                workspaceId_id: {
                  workspaceId: getWorkspaceId(),
                  id,
                },
                clientId,
              },

              data,
            })
          : await tx.socialAccount.create({
              data: {
                ...data,
                workspaceId: getWorkspaceId(),
                clientId,
                createdBy: getUserId(),
              },
            })

        return mapSocialAccount(saved)
      })
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException({
          code: 'CONFLICT',
          message:
            'This platform account ID is already registered.',
        })
      }

      throw error
    }
  }

  async archive(
    clientId: string,
    id: string,
    archived: boolean
  ) {
    return this.database.$transaction(async tx => {
      await lockWritableClient(tx, clientId)

      const account = await this.find(
        clientId, id, tx
      )

      if (Boolean(account.archivedAt) === archived) {
        return mapSocialAccount(account)
      }

      if (!archived) {
        const brand = await this.brands.find(
          clientId,
          account.brandId,
          tx
        )

        if (brand.archivedAt) {
          throw new ConflictException({
            code: 'RESOURCE_ARCHIVED',
            message: 'Restore the associated brand first.',
          })
        }
      }

      const saved = await tx.socialAccount.update({
        where: {
          workspaceId_id: {
            workspaceId: getWorkspaceId(),
            id,
          },
          clientId,
        },

        data: {
          archivedAt: archived ? new Date() : null,
          archivedBy: archived ? getUserId() : null,

          isActive: false,
          publishingEnabled: false,

          updatedBy: getUserId(),
        },
      })

      return mapSocialAccount(saved)
    })
  }
}
