import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common'

import type { Prisma } from '@social-medea/database'

import { DatabaseService } from '../database/database.service'
import { ClientsRepository } from '../clients/clients.repository'
import { ServicesService } from '../services/services.service'

import { getWorkspaceId, getUserId } from '../common/context/workspace-context'

import { lockWritableClient } from '../common/context/client-write'
import { validate } from '../common/validation/validate'

import {
  subscriptionSchema,
} from '../common/validation/service-management.schema'

import {
  lockServiceWorkspace,
  ensureEditable,
  archiveData,
  serviceListSchema,
} from '../services/services.context'

import {
  toDatabaseDate,
} from '../services/services.mapper'

import {
  mapSubscription,
} from './subscriptions.mapper'

@Injectable()
export class SubscriptionsService {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,

    @Inject(ClientsRepository)
    private readonly clients: ClientsRepository,

    @Inject(ServicesService)
    private readonly services: ServicesService
  ) {}

  private async find(
    clientId: string,
    id: string,
    db: Prisma.TransactionClient = this.database
  ) {
    const record =
      await db.clientSubscription.findFirst({
        where: {
          workspaceId: getWorkspaceId(),
          clientId,
          id,
        },
      })

    if (!record) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Subscription could not be found.',
      })
    }

    return record
  }

  async list(clientId: string, input: unknown) {
    const query = validate(serviceListSchema, input)

    await this.clients.find(clientId)

    const records =
      await this.database.clientSubscription.findMany({
        where: {
          workspaceId: getWorkspaceId(),
          clientId,

          ...(!query.includeArchived
            ? { archivedAt: null }
            : {}),
        },

        orderBy: [
          { name: 'asc' },
          { id: 'asc' },
        ],
      })

    return records.map(mapSubscription)
  }

  async get(clientId: string, id: string) {
    return mapSubscription(
      await this.find(clientId, id)
    )
  }

  async save(
    clientId: string,
    input: unknown,
    id?: string
  ) {
    const request = validate(
      subscriptionSchema, input
    )

    return this.database.$transaction(async tx => {
      await lockServiceWorkspace(tx)
      await lockWritableClient(tx, clientId)

      const existing = id
        ? await this.find(clientId, id, tx)
        : null

      if (existing) {
        ensureEditable(existing)

        if (existing.packageId !== request.packageId) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message:
              'The linked package cannot be changed.',
          })
        }
      } else {
        const servicePackage =
          await this.services.findPackage(
            request.packageId, tx
          )

        if (
          !servicePackage.isActive ||
          servicePackage.archivedAt ||
          servicePackage.billingCycle === 'one_time' ||
          servicePackage.items.length === 0
        ) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message:
              'Select an active recurring service package.',
          })
        }

        const serviceIds =
          servicePackage.items.map(
            item => item.serviceId
          )

        const available = await tx.service.count({
          where: {
            workspaceId: getWorkspaceId(),
            id: { in: serviceIds },
            isActive: true,
            archivedAt: null,
          },
        })

        if (available !== serviceIds.length) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message:
              'The package contains unavailable services.',
          })
        }
      }

      const cancelledAt =
        request.status === 'cancelled'
          ? existing?.cancelledAt ?? new Date()
          : null

      const data = {
        packageId: request.packageId,

        name: request.name,
        description: request.description,
        status: request.status,

        price: request.price.amount,
        currencyCode: request.price.currencyCode,

        billingCycle: request.billingCycle,

        startDate:
          toDatabaseDate(request.startDate),

        endDate:
          toDatabaseDate(request.endDate),

        currentPeriodStart:
          toDatabaseDate(request.currentPeriodStart),

        currentPeriodEnd:
          toDatabaseDate(request.currentPeriodEnd),

        nextBillingDate:
          toDatabaseDate(request.nextBillingDate),

        cancelledAt,

        autoRenew:
          request.status === 'cancelled'
            ? false
            : request.autoRenew,

        notes: request.notes,
        updatedBy: getUserId(),
      }

      const saved = id
        ? await tx.clientSubscription.update({
            where: {
              workspaceId_id: { workspaceId: getWorkspaceId(), id },
              clientId,
            },

            data,
          })
        : await tx.clientSubscription.create({
            data: {
              ...data,
              workspaceId: getWorkspaceId(),
              clientId,
              createdBy: getUserId(),
            },
          })

      return mapSubscription(saved)
    })
  }

  async archive(
    clientId: string,
    id: string,
    archived: boolean
  ) {
    return this.database.$transaction(async tx => {
      await lockServiceWorkspace(tx)
      await lockWritableClient(tx, clientId)

      const record = await this.find(
        clientId, id, tx
      )

      if (Boolean(record.archivedAt) === archived) {
        return mapSubscription(record)
      }

      const saved =
        await tx.clientSubscription.update({
          where: {
            workspaceId_id: { workspaceId: getWorkspaceId(), id },
            clientId,
          },

          data: {
            ...archiveData(archived),

            status: archived ? 'cancelled' : 'draft',

            autoRenew: false,

            cancelledAt: archived
              ? record.cancelledAt ?? new Date()
              : null,
          },
        })

      if (archived) {
        await tx.clientService.updateMany({
          where: {
            workspaceId: getWorkspaceId(),
            clientId,
            subscriptionId: id,
            archivedAt: null,
          },

          data: {
            status: 'cancelled',
            autoRenew: false,
            updatedBy: getUserId(),
          },
        })
      }

      return mapSubscription(saved)
    })
  }
}
