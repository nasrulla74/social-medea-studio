import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'

import type { EntityId } from '@social-medea/shared-types'

import type {
  ServiceRequest,
  ServicePackageRequest,
  ClientServiceRequest,
  SubscriptionRequest,
} from '../schemas/service-management.schema'

import { clientService } from '../services'
import { clientQueryKeys } from '../constants/client-query-keys'
import { MOCK_WORKSPACE_ID } from '../mocks/mock-config'
import { invalidateClientData } from './client-cache'

export const serviceManagementKeys = {
  all: ['service-management', MOCK_WORKSPACE_ID] as const,

  catalogue: (includeArchived: boolean) =>
    [...serviceManagementKeys.all, 'catalogue', includeArchived] as const,

  packages: (includeArchived: boolean) =>
    [...serviceManagementKeys.all, 'packages', includeArchived] as const,

  assignments: (clientId: EntityId, includeArchived: boolean) =>
    [
      ...clientQueryKeys.detail(MOCK_WORKSPACE_ID, clientId),
      'services',
      includeArchived,
    ] as const,

  subscriptions: (clientId: EntityId, includeArchived: boolean) =>
    [
      ...clientQueryKeys.detail(MOCK_WORKSPACE_ID, clientId),
      'subscriptions',
      includeArchived,
    ] as const,
}

export function useServiceCatalogue(includeArchived = false) {
  return useQuery({
    queryKey: serviceManagementKeys.catalogue(includeArchived),
    queryFn: () => clientService.listServiceCatalogue(includeArchived),
  })
}

export function useServicePackages(includeArchived = false) {
  return useQuery({
    queryKey: serviceManagementKeys.packages(includeArchived),
    queryFn: () => clientService.listServicePackages(includeArchived),
  })
}

export function useClientServices(
  clientId: EntityId,
  includeArchived = false
) {
  return useQuery({
    queryKey: serviceManagementKeys.assignments(clientId, includeArchived),
    queryFn: () => clientService.listClientServices(clientId, includeArchived),
    enabled: Boolean(clientId),
  })
}

export function useClientSubscriptions(
  clientId: EntityId,
  includeArchived = false
) {
  return useQuery({
    queryKey: serviceManagementKeys.subscriptions(clientId, includeArchived),
    queryFn: () => clientService.listClientSubscriptions(clientId, includeArchived),
    enabled: Boolean(clientId),
  })
}

export function useSaveCatalogueService() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ request, id }: {
      request: ServiceRequest
      id?: EntityId
    }) => clientService.saveCatalogueService(request, id),

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: serviceManagementKeys.all,
      })
    },
  })
}

export function useSaveServicePackage() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ request, id }: {
      request: ServicePackageRequest
      id?: EntityId
    }) => clientService.saveServicePackage(request, id),

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: serviceManagementKeys.all,
      })
    },
  })
}

export function useSaveClientService(clientId: EntityId) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ request, id }: {
      request: ClientServiceRequest
      id?: EntityId
    }) => clientService.saveClientService(clientId, request, id),

    onSuccess: async () => {
      await invalidateClientData(queryClient, clientId)
    },
  })
}

export function useSaveClientSubscription(clientId: EntityId) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ request, id }: {
      request: SubscriptionRequest
      id?: EntityId
    }) => clientService.saveClientSubscription(clientId, request, id),

    onSuccess: async () => {
      await invalidateClientData(queryClient, clientId)
    },
  })
}

export function useCatalogueLifecycle() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ kind, id, archived }: {
      kind: 'service' | 'package'
      id: EntityId
      archived: boolean
    }) => {
      if (kind === 'service') {
        await clientService.archiveCatalogueService(id, archived)
      } else {
        await clientService.archiveServicePackage(id, archived)
      }
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: serviceManagementKeys.all,
      })
    },
  })
}

export function useClientServiceLifecycle(clientId: EntityId) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ kind, id, archived }: {
      kind: 'service' | 'subscription'
      id: EntityId
      archived: boolean
    }) => {
      if (kind === 'service') {
        await clientService.archiveClientService(clientId, id, archived)
      } else {
        await clientService.archiveClientSubscription(clientId, id, archived)
      }
    },

    onSuccess: async () => {
      await invalidateClientData(queryClient, clientId)
    },
  })
}
