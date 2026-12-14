import { z } from 'zod'

import {
  BRAND_TONES,
  CLIENT_INDUSTRIES,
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

const color = z.string().trim()
  .refine(
    value => !value || /^#[0-9a-fA-F]{6}$/.test(value),
    'Enter a valid HEX color.'
  )
  .transform(value => value || null)
  .nullable()

const traits = z.array(z.string().trim().min(1).max(150)).max(40)
const age = z.int().min(0).max(120).nullable()
const audience = z.strictObject({
  name: z.string().trim().min(1).max(120),
  description: text(2000),
  minimumAge: age,
  maximumAge: age,
  interests: traits,
  painPoints: traits,
  goals: traits,
  demographics: traits,
  locations: traits,
  languages: traits,
  countries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(40),
}).refine(a => a.minimumAge === null || a.maximumAge === null || a.minimumAge <= a.maximumAge,
  { message: 'Minimum age must not exceed maximum age.', path: ['maximumAge'] })

export const brandSchema = z.strictObject({
  preferredTopics: traits.optional(),
  prohibitedTopics: traits.optional(),
  expectedUpdatedAt: z.iso.datetime().optional(),
  contentPillars: traits.optional(),
  keywords: traits.optional(),
  hashtags: traits.optional(),
  contentLanguages: traits.optional(),
  audiences: z.array(audience).max(30).optional(),
  name: z.string().trim().min(2).max(150),
  tagline: text(250),
  description: text(5000),
  industry: z.enum(CLIENT_INDUSTRIES).nullable(),
  status: z.enum(['draft', 'active', 'inactive']),
  website: url,
  mission: text(3000),
  vision: text(3000),
  values: z.array(z.string().trim().min(1).max(150)).max(30),
  logoUrl: url,
  primaryColor: color,
  secondaryColor: color,
  headingFont: text(100),
  bodyFont: text(100),
  visualStyle: text(2000),
  guidelinesUrl: url,
  tones: z.array(z.enum(BRAND_TONES)).max(BRAND_TONES.length),
  writingStyle: text(2000),
  voiceGuidelines: text(5000),
  contentInstructions: text(5000),
  isPrimary: z.boolean(),
  tags: z.array(z.string().trim().min(1).max(50)).max(30),
})

export type BrandFormInput = z.input<typeof brandSchema>
export type BrandRequest = z.output<typeof brandSchema>
