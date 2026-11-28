import {
  useQuery,
  keepPreviousData,
} from '@tanstack/react-query'

import type {
  EntityId,
  ClientListQuery,
} from '@social-medea/shared-types'

import {
  clientQueries,
} from './client-query-options'

export function useClients(
  query: ClientListQuery = {}
) {
  return useQuery({
    ...clientQueries.list(query),

    placeholderData: keepPreviousData,
  })
}

export function useClient(
  clientId: EntityId
) {
  return useQuery(
    clientQueries.detail(clientId)
  )
}

export function useClientOverview(
  clientId: EntityId
) {
  return useQuery(
    clientQueries.overview(clientId)
  )
}

export function useClientStatistics() {
  return useQuery(
    clientQueries.statistics()
  )
}
