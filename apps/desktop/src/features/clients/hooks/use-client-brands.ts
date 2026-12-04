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
import type { BrandRequest } from '../schemas/brand.schema'

export const brandQueryKeys = {
  all: (clientId: EntityId) => [
    ...clientQueryKeys.detail(MOCK_WORKSPACE_ID, clientId),
    'brands',
  ] as const,

  list: (clientId: EntityId, includeArchived: boolean) => [
    ...brandQueryKeys.all(clientId),
    { includeArchived },
  ] as const,
}

export function useClientBrands(
  clientId: EntityId,
  includeArchived = false
) {
  return useQuery({
    queryKey: brandQueryKeys.list(clientId, includeArchived),
    queryFn: () =>
      clientService.listBrands(clientId, includeArchived),
    enabled: Boolean(clientId),
  })
}

export function useSaveBrand(clientId: EntityId) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      request,
    }: {
      id?: EntityId
      request: BrandRequest
    }) => clientService.saveBrand(clientId, request, id),

    onSuccess: async () => {
      await invalidateClientData(queryClient, clientId)
    },
  })
}

export function useArchiveBrand(clientId: EntityId) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      archived,
    }: {
      id: EntityId
      archived: boolean
    }) => clientService.archiveBrand(clientId, id, archived),

    onSuccess: async () => {
      await invalidateClientData(queryClient, clientId)
    },
  })
}
