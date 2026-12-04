import type {
  SocialAccount as DatabaseSocialAccount,
} from '@social-medea/database'

import {
  createDefaultSocialCapabilities,
} from '@social-medea/shared-types'

import type {
  SocialAccount,
} from '@social-medea/shared-types'

export function mapSocialAccount(
  record: DatabaseSocialAccount
): SocialAccount {
  return {
    id: record.id,
    workspaceId: record.workspaceId,
    clientId: record.clientId,
    brandId: record.brandId,

    platform: record.platform,
    accountType: record.accountType,
    platformAccountId: record.platformAccountId,

    displayName: record.displayName,
    username: record.username,
    profileUrl: record.profileUrl,
    avatarUrl: record.avatarUrl,

    connection: {
      provider: record.provider,
      status: record.connectionStatus,

      connectedAt:
        record.connectedAt?.toISOString() ?? null,

      disconnectedAt:
        record.disconnectedAt?.toISOString() ?? null,

      authorizationExpiresAt:
        record.authorizationExpiresAt?.toISOString() ?? null,

      lastVerifiedAt:
        record.lastVerifiedAt?.toISOString() ?? null,

      lastSuccessfulSyncAt:
        record.lastSuccessfulSyncAt?.toISOString() ?? null,

      requiresReauthorization:
        record.requiresReauthorization,

      lastErrorCode: record.lastErrorCode,
    },

    capabilities: {
      ...createDefaultSocialCapabilities(),
      ...(record.capabilities as Partial<
        SocialAccount['capabilities']
      >),
    },

    stats: record.stats as SocialAccount['stats'],

    timezone: record.timezone,
    publishingEnabled: record.publishingEnabled,
    requiresApproval: record.requiresApproval,
    isActive: record.isActive,

    tags: record.tags,
    notes: record.notes,

    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    archivedAt: record.archivedAt?.toISOString() ?? null,

    createdBy: record.createdBy,
    updatedBy: record.updatedBy,
    archivedBy: record.archivedBy,
  }
}
