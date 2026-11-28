import { z } from 'zod'

import {
  CLIENT_TYPES,
  CLIENT_INDUSTRIES,
} from '@social-medea/shared-types'

import type {
  CreateClientRequest,
  UpdateClientRequest,
} from '@social-medea/shared-types'

import {
  clientNameSchema,
  nullableText,
  emailSchema,
  phoneSchema,
  websiteSchema,
  currencyCodeSchema,
  timezoneSchema,
  languageCodeSchema,
  dateSchema,
  tagsSchema,
} from './client-fields.schema'

import {
  clientAddressSchema,
} from './client-address.schema'

export const createClientSchema = z.strictObject({
  name: clientNameSchema,

  type: z.enum(CLIENT_TYPES).optional(),

  industry: z.enum(CLIENT_INDUSTRIES)
    .nullable()
    .optional(),

  legalName: nullableText(200).optional(),

  registrationNumber: nullableText(100).optional(),

  taxNumber: nullableText(100).optional(),

  description: nullableText(2000).optional(),

  logoUrl: websiteSchema.optional(),

  email: emailSchema.optional(),

  phone: phoneSchema.optional(),

  website: websiteSchema.optional(),

  address: clientAddressSchema
    .nullable()
    .optional(),

  currencyCode: currencyCodeSchema.optional(),

  timezone: timezoneSchema.optional(),

  languageCode: languageCodeSchema.optional(),

  accountManagerId: nullableText(128).optional(),

  onboardingDate: dateSchema.optional(),

  tags: tagsSchema.optional(),
}) satisfies z.ZodType<CreateClientRequest>

export const updateClientSchema = createClientSchema
  .partial()
  .refine(
    (value) =>
      Object.values(value).some(
        (field) => field !== undefined
      ),
    'At least one field must be provided'
  ) satisfies z.ZodType<UpdateClientRequest>

export type CreateClientInput =
  z.input<typeof createClientSchema>

export type CreateClientValues =
  z.output<typeof createClientSchema>

export type UpdateClientInput =
  z.input<typeof updateClientSchema>

export type UpdateClientValues =
  z.output<typeof updateClientSchema>
