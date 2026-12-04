import { z } from 'zod'

import type { Address } from '@social-medea/shared-types'

import {
  nullableText,
  countryCodeSchema,
} from './client-fields.schema'

export const clientAddressSchema = z.strictObject({
  addressLine1: nullableText(200),
  addressLine2: nullableText(200),
  city: nullableText(100),
  state: nullableText(100),
  postalCode: nullableText(20),

  countryCode: z.union([
    z.literal('').transform(() => null),
    countryCodeSchema,
    z.null(),
  ]),
}) satisfies z.ZodType<Address>

export type ClientAddressInput =
  z.input<typeof clientAddressSchema>

export type ClientAddressValues =
  z.output<typeof clientAddressSchema>
