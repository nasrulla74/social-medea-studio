import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common'

import type { Prisma } from '@social-medea/database'

import { DatabaseService } from '../database/database.service'
import { WorkspaceCounterService } from '../database/workspace-counter.service'

import { getWorkspaceId, getUserId } from '../common/context/workspace-context'

import { validate } from '../common/validation/validate'

import {
  serviceSchema,
  servicePackageSchema,
} from '../common/validation/service-management.schema'

import {
  lockServiceWorkspace,
  ensureEditable,
  archiveData,
  serviceListSchema,
} from './services.context'

import {
  mapService,
  mapServicePackage,
} from './services.mapper'

@Injectable()
export class ServicesService {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,

    @Inject(WorkspaceCounterService)
    private readonly counters: WorkspaceCounterService
  ) {}

  async findService(
    id: string,
    db: Prisma.TransactionClient = this.database
  ) {
    const record = await db.service.findUnique({
      where: {
        workspaceId_id: {
          workspaceId: getWorkspaceId(),
          id,
        },
      },
    })

    if (!record) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Service could not be found.',
      })
    }

    return record
  }

  async findPackage(
    id: string,
    db: Prisma.TransactionClient = this.database
  ) {
    const record = await db.servicePackage.findUnique({
      where: {
        workspaceId_id: {
          workspaceId: getWorkspaceId(),
          id,
        },
      },

      include: {
        items: {
          orderBy: { serviceId: 'asc' },
        },
      },
    })

    if (!record) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Service package could not be found.',
      })
    }

    return record
  }

  async ensureAvailableService(
    id: string,
    tx: Prisma.TransactionClient
  ) {
    const service = await this.findService(id, tx)

    if (!service.isActive || service.archivedAt) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Select an active service.',
      })
    }

    return service
  }

  async listServices(input: unknown) {
    const query = validate(serviceListSchema, input)

    const records = await this.database.service.findMany({
      where: {
        workspaceId: getWorkspaceId(),

        ...(!query.includeArchived
          ? { archivedAt: null }
          : {}),
      },

      orderBy: [
        { name: 'asc' },
        { id: 'asc' },
      ],
    })

    return records.map(mapService)
  }

  async getService(id: string) {
    return mapService(await this.findService(id))
  }

  async saveService(input: unknown, id?: string) {
    const request = validate(serviceSchema, input)

    return this.database.$transaction(async tx => {
      await lockServiceWorkspace(tx)

      if (id) {
        ensureEditable(await this.findService(id, tx))
      }

      const data = {
        name: request.name,
        description: request.description,
        category: request.category,

        defaultPrice:
          request.defaultPrice?.amount ?? null,

        currencyCode:
          request.defaultPrice?.currencyCode ?? null,

        billingCycle: request.defaultBillingCycle,

        deliverables:
          request.deliverables as unknown as
            Prisma.InputJsonValue,

        isActive: request.isActive,
        tags: request.tags,
        updatedBy: getUserId(),
      }

      const saved = id
        ? await tx.service.update({
            where: {
              workspaceId_id: { workspaceId: getWorkspaceId(), id },
            },
            data,
          })
        : await tx.service.create({
            data: {
              ...data,
              workspaceId: getWorkspaceId(),

              code: await this.counters.next(
                getWorkspaceId(), 'service', tx
              ),

              createdBy: getUserId(),
            },
          })

      return mapService(saved)
    })
  }

  async archiveService(
    id: string,
    archived: boolean
  ) {
    return this.database.$transaction(async tx => {
      await lockServiceWorkspace(tx)

      const record = await this.findService(id, tx)

      if (Boolean(record.archivedAt) === archived) {
        return mapService(record)
      }

      const saved = await tx.service.update({
        where: {
          workspaceId_id: { workspaceId: getWorkspaceId(), id },
        },

        data: {
          ...archiveData(archived),
          isActive: false,
        },
      })

      return mapService(saved)
    })
  }

  async listPackages(input: unknown) {
    const query = validate(serviceListSchema, input)

    const records =
      await this.database.servicePackage.findMany({
        where: {
          workspaceId: getWorkspaceId(),

          ...(!query.includeArchived
            ? { archivedAt: null }
            : {}),
        },

        include: {
          items: {
            orderBy: { serviceId: 'asc' },
          },
        },

        orderBy: [
          { name: 'asc' },
          { id: 'asc' },
        ],
      })

    return records.map(mapServicePackage)
  }

  async getPackage(id: string) {
    return mapServicePackage(
      await this.findPackage(id)
    )
  }

  async savePackage(input: unknown, id?: string) {
    const request = validate(
      servicePackageSchema, input
    )

    return this.database.$transaction(async tx => {
      await lockServiceWorkspace(tx)

      if (id) {
        ensureEditable(await this.findPackage(id, tx))
      }

      const serviceIds = request.items.map(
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
            'All package items must reference active services.',
        })
      }

      const data = {
        name: request.name,
        description: request.description,
        price: request.price.amount,
        currencyCode: request.price.currencyCode,
        billingCycle: request.billingCycle,
        isActive: request.isActive,
        tags: request.tags,
        updatedBy: getUserId(),
      }

      const saved = id
        ? await tx.servicePackage.update({
            where: {
              workspaceId_id: { workspaceId: getWorkspaceId(), id },
            },
            data,
          })
        : await tx.servicePackage.create({
            data: {
              ...data,
              workspaceId: getWorkspaceId(),

              code: await this.counters.next(
                getWorkspaceId(), 'package', tx
              ),

              createdBy: getUserId(),
            },
          })

      await tx.servicePackageItem.deleteMany({
        where: {
          workspaceId: getWorkspaceId(),
          packageId: saved.id,
        },
      })

      await tx.servicePackageItem.createMany({
        data: request.items.map(item => ({
          workspaceId: getWorkspaceId(),
          packageId: saved.id,
          serviceId: item.serviceId,
          quantity: item.quantity,

          deliverables:
            item.deliverables as unknown as
              Prisma.InputJsonValue,
        })),
      })

      return mapServicePackage(
        await this.findPackage(saved.id, tx)
      )
    })
  }

  async archivePackage(
    id: string,
    archived: boolean
  ) {
    return this.database.$transaction(async tx => {
      await lockServiceWorkspace(tx)

      const record = await this.findPackage(id, tx)

      if (Boolean(record.archivedAt) === archived) {
        return mapServicePackage(record)
      }

      const saved = await tx.servicePackage.update({
        where: {
          workspaceId_id: { workspaceId: getWorkspaceId(), id },
        },

        data: {
          ...archiveData(archived),
          isActive: false,
        },

        include: {
          items: {
            orderBy: { serviceId: 'asc' },
          },
        },
      })

      return mapServicePackage(saved)
    })
  }
}
