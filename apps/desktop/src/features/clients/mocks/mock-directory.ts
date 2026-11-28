import {
  CLIENT_STATUSES,
  CLIENT_TYPES,
  CLIENT_INDUSTRIES,
} from '@social-medea/shared-types'

import type {
  ClientDirectoryItem,
  ClientStatistics,
} from '@social-medea/shared-types'

import { MOCK_CLIENTS } from './mock-clients'
import { MOCK_CONTACTS } from './mock-contacts'
import { MOCK_BRANDS } from './mock-brands'
import { MOCK_CLIENT_SERVICES } from './mock-services'
import {
  MOCK_SOCIAL_ACCOUNTS,
} from './mock-social-accounts'

export const MOCK_CLIENT_DIRECTORY:
  ClientDirectoryItem[] = MOCK_CLIENTS.map(
    (client) => ({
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

      tags: [...client.tags],

      createdAt: client.createdAt,
      updatedAt: client.updatedAt,

      brandCount: MOCK_BRANDS.filter(
        (brand) =>
          brand.clientId === client.id &&
          brand.archivedAt === null
      ).length,

      contactCount: MOCK_CONTACTS.filter(
        (contact) =>
          contact.clientId === client.id &&
          contact.archivedAt === null
      ).length,

      socialAccountCount:
        MOCK_SOCIAL_ACCOUNTS.filter(
          (account) =>
            account.clientId === client.id &&
            account.archivedAt === null
        ).length,

      activeServiceCount:
        MOCK_CLIENT_SERVICES.filter(
          (service) =>
            service.clientId === client.id &&
            service.status === 'active' &&
            service.archivedAt === null
        ).length,
    })
  )

function createCountRecord<T extends string>(
  keys: readonly T[]
): Record<T, number> {
  return Object.fromEntries(
    keys.map((key) => [key, 0])
  ) as Record<T, number>
}

export function createMockClientStatistics():
  ClientStatistics {
  const byStatus = createCountRecord(CLIENT_STATUSES)
  const byType = createCountRecord(CLIENT_TYPES)
  const byIndustry = createCountRecord(CLIENT_INDUSTRIES)

  let unclassifiedIndustryCount = 0

  for (const client of MOCK_CLIENTS) {
    byStatus[client.status]++
    byType[client.type]++

    if (client.industry === null) {
      unclassifiedIndustryCount++
    } else {
      byIndustry[client.industry]++
    }
  }

  return {
    totalClients: MOCK_CLIENTS.length,

    byStatus,
    byType,
    byIndustry,

    unclassifiedIndustryCount,

    totalBrands: MOCK_BRANDS.filter(
      (brand) => brand.archivedAt === null
    ).length,

    totalContacts: MOCK_CONTACTS.filter(
      (contact) => contact.archivedAt === null
    ).length,

    totalSocialAccounts:
      MOCK_SOCIAL_ACCOUNTS.filter(
        (account) => account.archivedAt === null
      ).length,

    totalActiveServices:
      MOCK_CLIENT_SERVICES.filter(
        (service) =>
          service.status === 'active' &&
          service.archivedAt === null
      ).length,
  }
}

export const MOCK_CLIENT_STATISTICS =
  createMockClientStatistics()
