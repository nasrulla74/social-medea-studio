import { z } from 'zod'

import {
  CLIENT_STATUSES,
  CLIENT_TYPES,
  CLIENT_INDUSTRIES,
  CLIENT_SORT_FIELDS,
  PAGINATION_DEFAULTS,
  DEFAULT_CLIENT_LIST_QUERY,
} from '@social-medea/shared-types'

import type {
  ClientListQuery,
} from '@social-medea/shared-types'

import {
  countryCodeSchema,
  tagsSchema,
} from './client-fields.schema'

export const clientListQuerySchema = z.strictObject({
  page: z.number()
    .int()
    .min(1)
    .default(PAGINATION_DEFAULTS.page),

  pageSize: z.number()
    .int()
    .min(1)
    .max(PAGINATION_DEFAULTS.maxPageSize)
    .default(PAGINATION_DEFAULTS.pageSize),

  search: z.string()
    .trim()
    .max(200)
    .optional(),

  sortBy: z.enum(CLIENT_SORT_FIELDS)
    .default(DEFAULT_CLIENT_LIST_QUERY.sortBy),

  sortDirection: z.enum(['asc', 'desc'])
    .default(DEFAULT_CLIENT_LIST_QUERY.sortDirection),

  statuses: z.array(z.enum(CLIENT_STATUSES))
    .max(CLIENT_STATUSES.length)
    .optional(),

  types: z.array(z.enum(CLIENT_TYPES))
    .max(CLIENT_TYPES.length)
    .optional(),

  industries: z.array(z.enum(CLIENT_INDUSTRIES))
    .max(CLIENT_INDUSTRIES.length)
    .optional(),

  accountManagerId: z.string()
    .trim()
    .min(1)
    .max(128)
    .optional(),

  countryCode: countryCodeSchema.optional(),

  tags: tagsSchema.optional(),

  includeArchived: z.boolean()
    .default(DEFAULT_CLIENT_LIST_QUERY.includeArchived),
}) satisfies z.ZodType<ClientListQuery>

export type ClientListQueryInput =
  z.input<typeof clientListQuerySchema>

export type ClientListQueryValues =
  z.output<typeof clientListQuerySchema>
