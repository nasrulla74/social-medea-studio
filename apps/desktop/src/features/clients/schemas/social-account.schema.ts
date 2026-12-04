import { z } from 'zod'

import {
  SOCIAL_PLATFORMS,
  SOCIAL_ACCOUNT_TYPES,
  SOCIAL_PROVIDERS,
} from '@social-medea/shared-types'

const text = (max: number) =>
  z.string().trim().max(max)
    .transform(value => value || null)
    .nullable()

const url = z.string().trim().max(2048)
  .refine(value => {
    if (!value) return true

    try {
      const parsed = new URL(value)

      return (
        ['http:', 'https:'].includes(parsed.protocol) &&
        !parsed.username &&
        !parsed.password
      )
    } catch {
      return false
    }
  }, 'Enter a valid HTTP or HTTPS URL.')
  .transform(value => value || null)
  .nullable()

export const socialAccountSchema = z.strictObject({
  brandId: z.string().trim().min(1).max(128),
  platform: z.enum(SOCIAL_PLATFORMS),
  accountType: z.enum(SOCIAL_ACCOUNT_TYPES),
  platformAccountId: text(250),
  displayName: z.string().trim().min(1).max(150),
  username: text(150),
  profileUrl: url,
  avatarUrl: url,
  provider: z.enum(SOCIAL_PROVIDERS),

  timezone: text(100).refine(value => {
    if (!value) return true

    try {
      new Intl.DateTimeFormat('en', { timeZone: value })
      return true
    } catch {
      return false
    }
  }, 'Enter a valid timezone.'),

  publishingEnabled: z.boolean(),
  requiresApproval: z.boolean(),
  isActive: z.boolean(),

  tags: z.array(
    z.string().trim().min(1).max(50)
  ).max(30).transform(values => [...new Set(values)]),

  notes: text(5000),
})

export type SocialAccountRequest =
  z.output<typeof socialAccountSchema>
