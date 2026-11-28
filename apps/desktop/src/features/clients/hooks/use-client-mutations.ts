import {
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'

import type {
  EntityId,
  CreateClientRequest,
  UpdateClientRequest,
  UpdateClientStatusRequest,
  ArchiveClientRequest,
  RestoreClientRequest,
} from '@social-medea/shared-types'

import {
  clientService,
} from '../services'

import {
  invalidateClientData,
} from './client-cache'

export interface UpdateClientVariables {
  clientId: EntityId
  request: UpdateClientRequest
}

export interface UpdateClientStatusVariables {
  clientId: EntityId
  request: UpdateClientStatusRequest
}

export interface ArchiveClientVariables {
  clientId: EntityId
  request?: ArchiveClientRequest
}

export interface RestoreClientVariables {
  clientId: EntityId
  request: RestoreClientRequest
}

export function useCreateClient() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (
      request: CreateClientRequest
    ) =>
      clientService.create(request),

    onSuccess: async () => {
      await invalidateClientData(queryClient)
    },
  })
}

export function useUpdateClient() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      clientId,
      request,
    }: UpdateClientVariables) =>
      clientService.update(
        clientId,
        request
      ),

    onSuccess: async (client) => {
      await invalidateClientData(
        queryClient,
        client.id
      )
    },
  })
}

export function useUpdateClientStatus() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      clientId,
      request,
    }: UpdateClientStatusVariables) =>
      clientService.updateStatus(
        clientId,
        request
      ),

    onSuccess: async (client) => {
      await invalidateClientData(
        queryClient,
        client.id
      )
    },
  })
}

export function useArchiveClient() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      clientId,
      request,
    }: ArchiveClientVariables) =>
      clientService.archive(
        clientId,
        request
      ),

    onSuccess: async (client) => {
      await invalidateClientData(
        queryClient,
        client.id
      )
    },
  })
}

export function useRestoreClient() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      clientId,
      request,
    }: RestoreClientVariables) =>
      clientService.restore(
        clientId,
        request
      ),

    onSuccess: async (client) => {
      await invalidateClientData(
        queryClient,
        client.id
      )
    },
  })
}
