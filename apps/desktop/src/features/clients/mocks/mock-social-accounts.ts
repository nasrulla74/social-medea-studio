import {
  createDefaultSocialCapabilities,
} from '@social-medea/shared-types'

import type {
  SocialAccount,
  SocialPlatform,
  SocialAccountType,
} from '@social-medea/shared-types'

import { MOCK_BRANDS } from './mock-brands'

import {
  createMockId,
  createMockEntity,
} from './mock-config'

const platforms: {
  platform: SocialPlatform
  accountType: SocialAccountType
}[] = [
  { platform: 'facebook', accountType: 'page' },
  { platform: 'instagram', accountType: 'business' },
  { platform: 'tiktok', accountType: 'business' },
  { platform: 'youtube', accountType: 'channel' },
  { platform: 'linkedin', accountType: 'organization' },
  { platform: 'threads', accountType: 'business' },
]

export const MOCK_SOCIAL_ACCOUNTS: SocialAccount[] =
  MOCK_BRANDS.flatMap((brand, brandIndex) => {
    return [0, 1].map((offset) => {
      const number = brandIndex * 2 + offset + 1

      const platform =
        platforms[
          (brandIndex * 2 + offset) % platforms.length
        ]

      return {
        ...createMockEntity(
          createMockId('social', number)
        ),

        clientId: brand.clientId,
        brandId: brand.id,

        platform: platform.platform,
        accountType: platform.accountType,

        platformAccountId: null,

        displayName: brand.name,
        username: `demo_brand_${brandIndex + 1}`,

        profileUrl: null,
        avatarUrl: null,

        connection: {
          provider: 'manual',
          status: 'not_connected',

          connectedAt: null,
          disconnectedAt: null,

          authorizationExpiresAt: null,

          lastVerifiedAt: null,
          lastSuccessfulSyncAt: null,

          requiresReauthorization: false,
          lastErrorCode: null,
        },

        capabilities:
          createDefaultSocialCapabilities(),

        stats: null,

        timezone: 'Indian/Maldives',

        publishingEnabled: false,
        requiresApproval: true,

        isActive: brand.status === 'active',

        tags: ['demo'],
        notes: 'Fictional social media account.',
      }
    })
  })
