import { z } from 'zod'

import {
  CONTACT_ROLES,
  COMMUNICATION_CHANNELS,
} from '@social-medea/shared-types'

function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .nullable()
}

const emailSchema = z
  .union([
    z.literal(''),
    z.email(),
  ])
  .transform((value) => value || null)
  .nullable()

const phoneSchema = z
  .string()
  .trim()
  .max(40)
  .refine(
    (value) =>
      !value ||
      (
        /^[+\d\s().-]+$/.test(value) &&
        value.replace(/\D/g, '').length >= 7 &&
        value.replace(/\D/g, '').length <= 15
      ),
    'Enter a valid phone number.'
  )
  .transform((value) => value || null)
  .nullable()

export const contactSchema = z.strictObject({
  firstName: z.string().trim().min(1).max(100),
  lastName: optionalText(100),
  jobTitle: optionalText(150),
  department: optionalText(150),

  roles: z
    .array(z.enum(CONTACT_ROLES))
    .max(CONTACT_ROLES.length)
    .transform((roles) => [...new Set(roles)]),

  email: emailSchema,
  phone: phoneSchema,
  mobile: phoneSchema,

  whatsapp: phoneSchema,
  viber: phoneSchema,
  telegram: optionalText(100),

  preferredChannel:
    z.enum(COMMUNICATION_CHANNELS).nullable(),

  languageCode: optionalText(35).refine(
    (value) => {
      if (!value) return true

      try {
        Intl.getCanonicalLocales(value)
        return true
      } catch {
        return false
      }
    },
    'Enter a valid language code.'
  ),

  isPrimary: z.boolean(),
  isActive: z.boolean(),

  notes: optionalText(5000),
}).refine(
  (data) => !data.isPrimary || data.isActive,
  {
    path: ['isPrimary'],
    message: 'A primary contact must be active.',
  }
)

export type ContactFormInput =
  z.input<typeof contactSchema>

export type ContactFormValues =
  z.output<typeof contactSchema>

export type CreateContactRequest =
  ContactFormValues

export type UpdateContactRequest =
  ContactFormValues
