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
  clientServiceSchema,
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

import { mapAssignment } from './subscriptions.mapper'

@Injectable()
export class AssignmentsService {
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
    const record = await db.clientService.findFirst({
      where: {
        workspaceId: getWorkspaceId(),
        clientId,
        id,
      },
    })

    if (!record) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Client service could not be found.',
      })
    }

    return record
  }

  async list(clientId: string, input: unknown) {
    const query = validate(serviceListSchema, input)

    await this.clients.find(clientId)

    const records =
      await this.database.clientService.findMany({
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

    return records.map(mapAssignment)
  }

  async get(clientId: string, id: string) {
    return mapAssignment(
      await this.find(clientId, id)
    )
  }

  async save(
    clientId: string,
    input: unknown,
    id?: string
  ) {
    const request = validate(
      clientServiceSchema, input
    )

    return this.database.$transaction(async tx => {
      await lockServiceWorkspace(tx)
      await lockWritableClient(tx, clientId)

      const existing = id
        ? await this.find(clientId, id, tx)
        : null

      if (existing) {
        ensureEditable(existing)

        if (
          existing.subscriptionId ||
          existing.serviceId !== request.serviceId
        ) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message:
              'The linked service cannot be changed. Manage subscription services through their subscription.',
          })
        }
      }

      if (request.brandId) {
        const brand = await tx.brand.findFirst({
          where: {
            workspaceId: getWorkspaceId(),
            clientId,
            id: request.brandId,
            archivedAt: null,
          },

          select: { id: true },
        })

        if (!brand) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message:
              'Select a valid brand for this client.',
          })
        }
      }

      if (request.assignedTo) {
        const member =
          await tx.workspaceMembership.findFirst({
            where: {
              workspaceId: getWorkspaceId(),
              userId: request.assignedTo,
              isActive: true,

              user: {
                isActive: true,
              },
            },

            select: { userId: true },
          })

        if (!member) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message:
              'Select an active workspace member.',
          })
        }
      }

      const category = existing
        ? existing.category
        : (
            await this.services.ensureAvailableService(
              request.serviceId,
              tx
            )
          ).category

      const data = {
        serviceId: request.serviceId,
        brandId: request.brandId,

        name: request.name,
        description: request.description,
        category,
        status: request.status,

        price: request.price.amount,
        currencyCode: request.price.currencyCode,

        billingCycle: request.billingCycle,

        startDate: toDatabaseDate(request.startDate),
        endDate: toDatabaseDate(request.endDate),

        autoRenew: request.autoRenew,

        deliverables:
          request.deliverables as unknown as
            Prisma.InputJsonValue,

        assignedTo: request.assignedTo,
        notes: request.notes,

        updatedBy: getUserId(),
      }

      const saved = id
        ? await tx.clientService.update({
            where: {
              workspaceId_id: { workspaceId: getWorkspaceId(), id },
              clientId,
            },

            data,
          })
        : await tx.clientService.create({
            data: {
              ...data,
              workspaceId: getWorkspaceId(),
              clientId,
              subscriptionId: null,
              createdBy: getUserId(),
            },
          })

      return mapAssignment(saved)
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

      if (record.subscriptionId) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message:
            'Manage this service through its subscription.',
        })
      }

      if (Boolean(record.archivedAt) === archived) {
        return mapAssignment(record)
      }

      const saved = await tx.clientService.update({
        where: {
          workspaceId_id: { workspaceId: getWorkspaceId(), id },
          clientId,
        },

        data: {
          ...archiveData(archived),
          status: archived ? 'cancelled' : 'draft',
          autoRenew: false,
        },
      })

      return mapAssignment(saved)
    })
  }
}
