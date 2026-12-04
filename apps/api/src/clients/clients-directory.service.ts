import {
  Injectable,
  Inject,
  BadRequestException,
} from '@nestjs/common'

import type { Prisma } from '@social-medea/database'

import {
  CLIENT_STATUSES,
  CLIENT_TYPES,
  CLIENT_INDUSTRIES,
} from '@social-medea/shared-types'

import type {
  ClientStatistics,
  ClientDirectoryItem,
  PaginatedResponse,
} from '@social-medea/shared-types'

import { DatabaseService } from '../database/database.service'

import { getWorkspaceId } from '../common/context/workspace-context'

import { parseClientQuery } from './client-query.parser'
import { mapClient } from './clients.mapper'

function countRecord<T extends string>(
  keys: readonly T[]
): Record<T, number> {
  return Object.fromEntries(
    keys.map(key => [key, 0])
  ) as Record<T, number>
}

@Injectable()
export class ClientsDirectoryService {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService
  ) {}

  async list(
    input: Record<string, unknown>
  ): Promise<PaginatedResponse<ClientDirectoryItem>> {
    const query = parseClientQuery(input)

    const skip = (query.page - 1) * query.pageSize

    if (!Number.isSafeInteger(skip) || skip > 2147483647) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Page number is too large.',
      })
    }

    const where: Prisma.ClientWhereInput = {
      workspaceId: getWorkspaceId(),
    }

    if (!query.includeArchived) {
      where.archivedAt = null
    }

    if (query.statuses?.length) {
      where.status = { in: query.statuses }
    }

    if (query.types?.length) {
      where.type = { in: query.types }
    }

    if (query.industries?.length) {
      where.industry = { in: query.industries }
    }

    if (query.accountManagerId) {
      where.accountManagerId = query.accountManagerId
    }

    if (query.countryCode) {
      where.countryCode = query.countryCode
    }

    if (query.tags?.length) {
      where.tags = { hasEvery: query.tags }
    }

    if (query.search) {
      const contains = {
        contains: query.search,
        mode: 'insensitive' as const,
      }

      where.OR = [
        { name: contains },
        { legalName: contains },
        { code: contains },
        { email: contains },
        { phone: contains },
        { registrationNumber: contains },
        { taxNumber: contains },
      ]
    }

    const [totalItems, records] =
      await this.database.$transaction([
        this.database.client.count({ where }),

        this.database.client.findMany({
          where,

          skip,
          take: query.pageSize,

          orderBy: [
            { [query.sortBy]: query.sortDirection },
            { id: 'asc' },
          ],

          include: {
            _count: {
              select: {
                contacts: {
                  where: { archivedAt: null },
                },
                brands: {
                  where: { archivedAt: null },
                },
                socialAccounts: {
                  where: { archivedAt: null },
                },
                services: {
                  where: {
                    archivedAt: null,
                    status: 'active',
                  },
                },
              },
            },
          },
        }),
      ], {
        isolationLevel: 'RepeatableRead',
      })

    const items: ClientDirectoryItem[] =
      records.map(({ _count, ...record }) => {
        const client = mapClient(record)

        return {
          id: client.id,
          workspaceId: client.workspaceId,
          code: client.code,
          name: client.name,
          logoUrl: client.logoUrl,
          type: client.type,
          industry: client.industry,
          status: client.status,
          email: client.email,
          phone: client.phone,
          accountManagerId: client.accountManagerId,
          tags: client.tags,
          createdAt: client.createdAt,
          updatedAt: client.updatedAt,

          contactCount: _count.contacts,
          brandCount: _count.brands,
          socialAccountCount: _count.socialAccounts,
          activeServiceCount: _count.services,
        }
      })

    const totalPages = Math.ceil(
      totalItems / query.pageSize
    )

    return {
      items,

      meta: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPreviousPage: query.page > 1,
      },
    }
  }

  async statistics(): Promise<ClientStatistics> {
    const visible = {
      workspaceId: getWorkspaceId(),
      archivedAt: null,
      client: {
        archivedAt: null,
      },
    }

    const [
      statuses,
      types,
      industries,
      totalBrands,
      totalContacts,
      totalSocialAccounts,
      totalActiveServices,
    ] = await this.database.$transaction(async tx =>
      Promise.all([
      tx.client.groupBy({
        by: ['status'],
        where: { workspaceId: getWorkspaceId() },
        _count: { _all: true },
      }),

      tx.client.groupBy({
        by: ['type'],
        where: { workspaceId: getWorkspaceId() },
        _count: { _all: true },
      }),

      tx.client.groupBy({
        by: ['industry'],
        where: { workspaceId: getWorkspaceId() },
        _count: { _all: true },
      }),

      tx.brand.count({
        where: visible,
      }),

      tx.clientContact.count({
        where: visible,
      }),

      tx.socialAccount.count({
        where: visible,
      }),

      tx.clientService.count({
        where: {
          ...visible,
          status: 'active',
        },
      }),
    ]), {
      isolationLevel: 'RepeatableRead',
    })

    const byStatus = countRecord(CLIENT_STATUSES)
    const byType = countRecord(CLIENT_TYPES)
    const byIndustry = countRecord(CLIENT_INDUSTRIES)

    let totalClients = 0
    let unclassifiedIndustryCount = 0

    for (const row of statuses) {
      byStatus[row.status] = row._count._all
      totalClients += row._count._all
    }

    for (const row of types) {
      byType[row.type] = row._count._all
    }

    for (const row of industries) {
      if (
        row.industry &&
        Object.prototype.hasOwnProperty.call(
          byIndustry,
          row.industry
        )
      ) {
        byIndustry[
          row.industry as keyof typeof byIndustry
        ] = row._count._all
      } else {
        unclassifiedIndustryCount += row._count._all
      }
    }

    return {
      totalClients,
      byStatus,
      byType,
      byIndustry,
      unclassifiedIndustryCount,
      totalBrands,
      totalContacts,
      totalSocialAccounts,
      totalActiveServices,
    }
  }
}
