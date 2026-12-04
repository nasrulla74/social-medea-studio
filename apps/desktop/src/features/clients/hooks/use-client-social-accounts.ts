import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'

import type { EntityId } from '@social-medea/shared-types'

import { clientService } from '../services'
import { clientQueryKeys } from '../constants/client-query-keys'
import { MOCK_WORKSPACE_ID } from '../mocks/mock-config'
import { invalidateClientData } from './client-cache'

import type {
  SocialAccountRequest,
} from '../schemas/social-account.schema'

export const socialAccountQueryKeys = {
  all: (clientId: EntityId) => [
    ...clientQueryKeys.detail(MOCK_WORKSPACE_ID, clientId),
    'social-accounts',
  ] as const,

  list: (clientId: EntityId, includeArchived: boolean) => [
    ...socialAccountQueryKeys.all(clientId),
    { includeArchived },
  ] as const,
}

export function useClientSocialAccounts(
  clientId: EntityId,
  includeArchived = false
) {
  return useQuery({
    queryKey: socialAccountQueryKeys.list(
      clientId,
      includeArchived
    ),
    queryFn: () =>
      clientService.listSocialAccounts(clientId, includeArchived),
    enabled: Boolean(clientId),
  })
}

export function useSaveSocialAccount(clientId: EntityId) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      request,
    }: {
      id?: EntityId
      request: SocialAccountRequest
    }) => clientService.saveSocialAccount(clientId, request, id),

    onSuccess: async () => {
      await invalidateClientData(queryClient, clientId)
    },
  })
}

export function useArchiveSocialAccount(clientId: EntityId) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      archived,
    }: {
      id: EntityId
      archived: boolean
    }) => clientService.archiveSocialAccount(
      clientId,
      id,
      archived
    ),

    onSuccess: async () => {
      await invalidateClientData(queryClient, clientId)
    },
  })
}
