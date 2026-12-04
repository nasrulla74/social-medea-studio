import { validate } from '../common/validation/validate'

import {
  clientListQuerySchema,
} from '../common/validation/client-query.schema'

export function parseClientQuery(
  input: Record<string, unknown>
) {
  const query = { ...input }

  for (const key of ['page', 'pageSize']) {
    if (typeof query[key] === 'string') {
      query[key] = Number(query[key])
    }
  }

  for (const key of [
    'statuses',
    'types',
    'industries',
    'tags',
  ]) {
    if (typeof query[key] === 'string') {
      query[key] = query[key].split(',')
        .map((value: string) => value.trim())
        .filter(Boolean)
    }
  }

  if (query.includeArchived === 'true') {
    query.includeArchived = true
  } else if (query.includeArchived === 'false') {
    query.includeArchived = false
  }

  return validate(clientListQuerySchema, query)
}
