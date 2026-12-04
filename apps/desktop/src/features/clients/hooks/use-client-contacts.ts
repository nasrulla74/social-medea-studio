import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'

import type {
  EntityId,
} from '@social-medea/shared-types'

import type {
  CreateContactRequest,
  UpdateContactRequest,
} from '../schemas/contact.schema'

import { clientService } from '../services'

import {
  clientQueryKeys,
} from '../constants/client-query-keys'

import {
  MOCK_WORKSPACE_ID,
} from '../mocks/mock-config'

import {
  invalidateClientData,
} from './client-cache'

export const contactQueryKeys = {
  all: (clientId: EntityId) =>
    [
      ...clientQueryKeys.detail(
        MOCK_WORKSPACE_ID,
        clientId
      ),
      'contacts',
    ] as const,

  list: (
    clientId: EntityId,
    includeArchived: boolean
  ) =>
    [
      ...contactQueryKeys.all(clientId),
      'list',
      { includeArchived },
    ] as const,

  detail: (
    clientId: EntityId,
    contactId: EntityId
  ) =>
    [
      ...contactQueryKeys.all(clientId),
      'detail',
      contactId,
    ] as const,
}

export function useClientContacts(
  clientId: EntityId,
  includeArchived = false
) {
  return useQuery({
    queryKey: contactQueryKeys.list(
      clientId,
      includeArchived
    ),

    queryFn: () =>
      clientService.listContacts(
        clientId,
        includeArchived
      ),

    enabled: Boolean(clientId),
  })
}

export function useClientContact(
  clientId: EntityId,
  contactId: EntityId | null
) {
  return useQuery({
    queryKey: contactQueryKeys.detail(
      clientId,
      contactId ?? ''
    ),

    queryFn: () =>
      clientService.getContact(
        clientId,
        contactId!
      ),

    enabled: Boolean(clientId && contactId),
  })
}

export function useCreateContact(
  clientId: EntityId
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (request: CreateContactRequest) =>
      clientService.createContact(
        clientId,
        request
      ),

    onSuccess: async () => {
      await invalidateClientData(
        queryClient,
        clientId
      )
    },
  })
}

export function useUpdateContact(
  clientId: EntityId
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      contactId,
      request,
    }: {
      contactId: EntityId
      request: UpdateContactRequest
    }) =>
      clientService.updateContact(
        clientId,
        contactId,
        request
      ),

    onSuccess: async () => {
      await invalidateClientData(
        queryClient,
        clientId
      )
    },
  })
}

export type ContactLifecycleAction =
  | 'primary'
  | 'activate'
  | 'deactivate'
  | 'archive'
  | 'restore'

export function useContactLifecycle(
  clientId: EntityId
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      contactId,
      action,
    }: {
      contactId: EntityId
      action: ContactLifecycleAction
    }) => {
      switch (action) {
        case 'primary':
          return clientService.setPrimaryContact(
            clientId,
            contactId
          )

        case 'activate':
          return clientService.setContactActive(
            clientId,
            contactId,
            true
          )

        case 'deactivate':
          return clientService.setContactActive(
            clientId,
            contactId,
            false
          )

        case 'archive':
          return clientService.archiveContact(
            clientId,
            contactId
          )

        case 'restore':
          return clientService.restoreContact(
            clientId,
            contactId
          )
      }
    },

    onSuccess: async () => {
      await invalidateClientData(
        queryClient,
        clientId
      )
    },
  })
}
