import type {
  QueryClient,
} from '@tanstack/react-query'

import type {
  EntityId,
} from '@social-medea/shared-types'

import {
  clientQueryKeys,
} from '../constants/client-query-keys'

import {
  MOCK_WORKSPACE_ID,
} from '../mocks/mock-config'

export async function invalidateClientLists(
  queryClient: QueryClient
): Promise<void> {
  await queryClient.invalidateQueries({
    queryKey: clientQueryKeys.lists(
      MOCK_WORKSPACE_ID
    ),
  })
}

export async function invalidateClientStatistics(
  queryClient: QueryClient
): Promise<void> {
  await queryClient.invalidateQueries({
    queryKey: clientQueryKeys.statistics(
      MOCK_WORKSPACE_ID
    ),
  })
}

export async function invalidateClientDetails(
  queryClient: QueryClient,
  clientId: EntityId
): Promise<void> {
  await queryClient.invalidateQueries({
    queryKey: clientQueryKeys.detail(
      MOCK_WORKSPACE_ID,
      clientId
    ),
  })
}

export async function invalidateClientData(
  queryClient: QueryClient,
  clientId?: EntityId
): Promise<void> {
  const tasks = [
    queryClient.invalidateQueries({ queryKey: ['brand-studio'] }),
    invalidateClientLists(queryClient),
    invalidateClientStatistics(queryClient),
  ]

  if (clientId) {
    tasks.push(
      invalidateClientDetails(
        queryClient,
        clientId
      )
    )
  }

  await Promise.all(tasks)
}

export async function invalidateAllClients(
  queryClient: QueryClient
): Promise<void> {
  await queryClient.invalidateQueries({
    queryKey: clientQueryKeys.workspace(
      MOCK_WORKSPACE_ID
    ),
  })
}
