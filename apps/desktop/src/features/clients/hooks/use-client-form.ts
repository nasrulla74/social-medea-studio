import { useCallback, useRef, useState } from 'react'
import { onlineManager } from '@tanstack/react-query'

import type {
  Client,
  ClientDirectoryItem,
  CreateClientRequest,
} from '@social-medea/shared-types'

import type {
  OperationFeedback,
} from '@/components/common/OperationNotification'

import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { clientService } from '../services'

import {
  useCreateClient,
  useUpdateClient,
} from './use-client-mutations'

type FormTarget =
  | { mode: 'create' }
  | { mode: 'edit'; client: Client }

export function useClientForm() {
  const createMutation = useCreateClient()
  const updateMutation = useUpdateClient()
  const isOnline = useOnlineStatus()

  const operationLock = useRef(false)

  const [target, setTarget] =
    useState<FormTarget | null>(null)

  const [isLoading, setIsLoading] = useState(false)

  const [error, setError] =
    useState<string | null>(null)

  const [feedback, setFeedback] =
    useState<OperationFeedback | null>(null)

  const isSaving =
    createMutation.isPending ||
    updateMutation.isPending

  const isPending = isLoading || isSaving

  const dismissFeedback = useCallback(() => {
    setFeedback(null)
  }, [])

  function resetErrors() {
    setError(null)
    createMutation.reset()
    updateMutation.reset()
  }

  function openCreate() {
    if (operationLock.current || isPending || target) return

    resetErrors()
    setTarget({ mode: 'create' })
  }

  async function openEdit(item: ClientDirectoryItem) {
    if (
      operationLock.current ||
      isPending ||
      target ||
      item.status === 'archived'
    ) return

    operationLock.current = true

    resetErrors()
    setIsLoading(true)

    try {
      if (!onlineManager.isOnline()) {
        throw new Error(
          'Connection unavailable. Reconnect before editing.'
        )
      }

      const client = await clientService.getById(item.id)

      if (client.status === 'archived') {
        throw new Error(
          'Restore this client before editing.'
        )
      }

      setTarget({
        mode: 'edit',
        client,
      })
    } catch (cause) {
      setFeedback({
        id: crypto.randomUUID(),
        type: 'error',
        title: 'Unable to open client',
        description:
          cause instanceof Error
            ? cause.message
            : 'Unable to retrieve client information.',
      })
    } finally {
      setIsLoading(false)
      operationLock.current = false
    }
  }

  function closeForm() {
    if (operationLock.current || isPending) return

    setTarget(null)
    resetErrors()
  }

  async function submitForm(request: CreateClientRequest) {
    if (!target || operationLock.current || isPending) return

    if (!onlineManager.isOnline()) {
      setError('Connection unavailable. Reconnect before saving.')
      return
    }

    operationLock.current = true
    setError(null)

    const currentTarget = target

    try {
      const client =
        currentTarget.mode === 'create'
          ? await createMutation.mutateAsync(request)
          : await updateMutation.mutateAsync({
              clientId: currentTarget.client.id,
              request,
            })

      setFeedback({
        id: crypto.randomUUID(),
        type: 'success',
        title:
          currentTarget.mode === 'create'
            ? 'Client created'
            : 'Client updated',
        description: `${client.name} has been saved successfully.`,
      })

      setTarget(null)
      resetErrors()
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to save client. Please try again.'
      )
    } finally {
      operationLock.current = false
    }
  }

  return {
    target,
    error,
    feedback,
    isOnline,
    isLoading,
    isSaving,
    isPending,
    openCreate,
    openEdit,
    closeForm,
    submitForm,
    dismissFeedback,
  }
}
