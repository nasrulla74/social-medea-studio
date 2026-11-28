import {
  CLIENT_STATUSES,
  CLIENT_TYPES,
  CLIENT_INDUSTRIES,
} from '@social-medea/shared-types'

import type {
  Client,
  ClientStatistics,
} from '@social-medea/shared-types'

import type {
  ClientRelations,
} from './client-directory.utils'

function createCountRecord<T extends string>(
  keys: readonly T[]
): Record<T, number> {
  return Object.fromEntries(
    keys.map((key) => [key, 0])
  ) as Record<T, number>
}

export function calculateClientStatistics(
  clients: Client[],
  relations: ClientRelations
): ClientStatistics {
  const byStatus = createCountRecord(CLIENT_STATUSES)
  const byType = createCountRecord(CLIENT_TYPES)
  const byIndustry = createCountRecord(CLIENT_INDUSTRIES)

  let unclassifiedIndustryCount = 0

  for (const client of clients) {
    byStatus[client.status]++
    byType[client.type]++

    if (client.industry === null) {
      unclassifiedIndustryCount++
    } else {
      byIndustry[client.industry]++
    }
  }

  const visibleClientIds = new Set(
    clients
      .filter((client) => client.status !== 'archived')
      .map((client) => client.id)
  )

  const isVisible = (
    item: {
      clientId: string
      archivedAt: string | null
    }
  ) =>
    visibleClientIds.has(item.clientId) &&
    item.archivedAt === null

  return {
    totalClients: clients.length,

    byStatus,
    byType,
    byIndustry,
    unclassifiedIndustryCount,

    totalBrands:
      relations.brands.filter(isVisible).length,

    totalContacts:
      relations.contacts.filter(isVisible).length,

    totalSocialAccounts:
      relations.socialAccounts.filter(isVisible).length,

    totalActiveServices:
      relations.services.filter(
        (item) =>
          isVisible(item) &&
          item.status === 'active'
      ).length,
  }
}
