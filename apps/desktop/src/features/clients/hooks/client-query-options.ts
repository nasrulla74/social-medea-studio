import { queryOptions } from '@tanstack/react-query'

import type {
  EntityId,
  ClientListQuery,
} from '@social-medea/shared-types'

import {
  clientQueryKeys,
} from '../constants/client-query-keys'

import {
  clientService,
} from '../services'

import type {
  ClientService,
} from '../services'

import {
  MOCK_WORKSPACE_ID,
} from '../mocks/mock-config'

export function createClientQueryOptions(
  service: ClientService = clientService
) {
  const workspaceId = MOCK_WORKSPACE_ID

  return {
    list: (query: ClientListQuery = {}) =>
      queryOptions({
        queryKey: clientQueryKeys.list(
          workspaceId,
          query
        ),

        queryFn: () => service.list(query),
      }),

    detail: (clientId: EntityId) =>
      queryOptions({
        queryKey: clientQueryKeys.detail(
          workspaceId,
          clientId
        ),

        queryFn: () =>
          service.getById(clientId),

        enabled: Boolean(clientId),
      }),

    overview: (clientId: EntityId) =>
      queryOptions({
        queryKey: clientQueryKeys.overview(
          workspaceId,
          clientId
        ),

        queryFn: () =>
          service.getOverview(clientId),

        enabled: Boolean(clientId),
      }),

    statistics: () =>
      queryOptions({
        queryKey: clientQueryKeys.statistics(
          workspaceId
        ),

        queryFn: () =>
          service.getStatistics(),
      }),
  }
}

export const clientQueries =
  createClientQueryOptions()
