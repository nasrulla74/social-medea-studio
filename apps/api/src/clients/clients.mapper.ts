import type {
  Client as DatabaseClient,
} from '@social-medea/database'

import type {
  Client,
  Address,
} from '@social-medea/shared-types'

export function mapClient(
  record: DatabaseClient
): Client {
  const { countryCode, ...client } = record

  void countryCode

  return {
    ...client,

    industry: record.industry as Client['industry'],

    address: record.address as Address | null,

    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),

    archivedAt:
      record.archivedAt?.toISOString() ?? null,

    onboardingDate:
      record.onboardingDate
        ?.toISOString().slice(0, 10) ?? null,
  }
}
