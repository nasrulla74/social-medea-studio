import { z } from 'zod'

export function nullableText(maxLength: number) {
  return z.string()
    .trim()
    .max(maxLength)
    .transform((value) => value || null)
    .nullable()
}

export const clientNameSchema = z.string()
  .trim()
  .min(2, 'Client name must contain at least 2 characters')
  .max(150, 'Client name cannot exceed 150 characters')

export const emailSchema = nullableText(254)
  .refine(
    (value) =>
      value === null ||
      z.string().email().safeParse(value).success,
    'Enter a valid email address'
  )

export const phoneSchema = nullableText(40)
  .refine(
    (value) => {
      if (value === null) return true

      const digits = value.replace(/\D/g, '')

      return /^\+?[\d\s().-]+$/.test(value) &&
        digits.length >= 7 &&
        digits.length <= 15
    },
    'Enter a valid phone number'
  )

export const websiteSchema = nullableText(2048)
  .refine(
    (value) => {
      if (value === null) return true

      try {
        const url = new URL(value)

        return (
          ['http:', 'https:'].includes(url.protocol) &&
          Boolean(url.hostname) &&
          !url.username &&
          !url.password
        )
      } catch {
        return false
      }
    },
    'Enter a valid HTTP or HTTPS URL'
  )

export const countryCodeSchema = z.string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Enter a two-letter country code')

export const currencyCodeSchema = z.string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'Enter a three-letter currency code')

export const timezoneSchema = z.string()
  .trim()
  .min(1, 'Timezone is required')
  .max(100)
  .refine(
    (value) => {
      try {
        new Intl.DateTimeFormat('en', {
          timeZone: value,
        })

        return true
      } catch {
        return false
      }
    },
    'Enter a valid timezone'
  )

export const languageCodeSchema = z.string()
  .trim()
  .min(2)
  .max(100)
  .refine(
    (value) => {
      try {
        Intl.getCanonicalLocales(value)
        return true
      } catch {
        return false
      }
    },
    'Enter a valid language code'
  )

export const dateSchema = nullableText(10)
  .refine(
    (value) => {
      if (value === null) return true

      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false
      }

      const date = new Date(`${value}T00:00:00.000Z`)

      return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    },
    'Enter a valid date in YYYY-MM-DD format'
  )

export const tagsSchema = z.array(
  z.string()
    .trim()
    .min(1, 'Tag cannot be empty')
    .max(50, 'Tag cannot exceed 50 characters')
)
  .max(20, 'A maximum of 20 tags is allowed')
  .transform((tags) => [...new Set(tags)])
