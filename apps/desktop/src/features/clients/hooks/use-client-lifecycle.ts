import {
  useCallback,
  useRef,
  useState,
} from 'react'

import {
  onlineManager,
} from '@tanstack/react-query'

import {
  CLIENT_STATUS_LABELS,
} from '@social-medea/shared-types'

import type {
  ClientDirectoryItem,
  ArchiveClientRequest,
  RestoreClientRequest,
} from '@social-medea/shared-types'

import type {
  OperationFeedback,
} from '@/components/common/OperationNotification'

import {
  useOnlineStatus,
} from '@/hooks/useOnlineStatus'

import {
  useArchiveClient,
  useRestoreClient,
} from './use-client-mutations'

const OFFLINE_MESSAGE =
  'Connection unavailable. Reconnect before submitting this operation.'

export function useClientLifecycle() {
  const archiveMutation = useArchiveClient()
  const restoreMutation = useRestoreClient()

  const isOnline = useOnlineStatus()

  const operationLock = useRef(false)

  const [archiveTarget, setArchiveTarget] =
    useState<ClientDirectoryItem | null>(null)

  const [restoreTarget, setRestoreTarget] =
    useState<ClientDirectoryItem | null>(null)

  const [feedback, setFeedback] =
    useState<OperationFeedback | null>(null)

  const dismissFeedback = useCallback(() => {
    setFeedback(null)
  }, [])

  const isPending =
    archiveMutation.isPending ||
    restoreMutation.isPending

  function openArchive(client: ClientDirectoryItem) {
    if (
      operationLock.current ||
      isPending ||
      client.status === 'archived'
    ) {
      return
    }

    archiveMutation.reset()
    setRestoreTarget(null)
    setArchiveTarget(client)
  }

  function openRestore(client: ClientDirectoryItem) {
    if (
      operationLock.current ||
      isPending ||
      client.status !== 'archived'
    ) {
      return
    }

    restoreMutation.reset()
    setArchiveTarget(null)
    setRestoreTarget(client)
  }

  function closeArchive() {
    if (operationLock.current || isPending) return

    setArchiveTarget(null)
    archiveMutation.reset()
  }

  function closeRestore() {
    if (operationLock.current || isPending) return

    setRestoreTarget(null)
    restoreMutation.reset()
  }

  async function confirmArchive(
    request: ArchiveClientRequest
  ) {
    if (
      !archiveTarget ||
      operationLock.current ||
      isPending ||
      !onlineManager.isOnline()
    ) {
      return
    }

    operationLock.current = true

    const target = archiveTarget

    try {
      await archiveMutation.mutateAsync({
        clientId: target.id,
        request,
      })

      setFeedback({
        id: crypto.randomUUID(),
        type: 'success',
        title: 'Client archived',
        description:
          `${target.name} has been archived successfully.`,
      })

      setArchiveTarget(null)
      archiveMutation.reset()
    } catch {
      // Mutation errors remain visible in the dialog.
    } finally {
      operationLock.current = false
    }
  }

  async function confirmRestore(
    request: RestoreClientRequest
  ) {
    if (
      !restoreTarget ||
      operationLock.current ||
      isPending ||
      !onlineManager.isOnline()
    ) {
      return
    }

    operationLock.current = true

    const target = restoreTarget

    try {
      await restoreMutation.mutateAsync({
        clientId: target.id,
        request,
      })

      setFeedback({
        id: crypto.randomUUID(),
        type: 'success',
        title: 'Client restored',
        description:
          `${target.name} has been restored as ` +
          `${CLIENT_STATUS_LABELS[request.status]}.`,
      })

      setRestoreTarget(null)
      restoreMutation.reset()
    } catch {
      // Mutation errors remain visible in the dialog.
    } finally {
      operationLock.current = false
    }
  }

  return {
    archiveTarget,
    restoreTarget,

    feedback,
    dismissFeedback,

    isOnline,
    isPending,

    isArchiving: archiveMutation.isPending,
    isRestoring: restoreMutation.isPending,

    isArchivePaused: archiveMutation.isPaused,
    isRestorePaused: restoreMutation.isPaused,

    archiveError:
      archiveMutation.error?.message ??
      (!isOnline ? OFFLINE_MESSAGE : null),

    restoreError:
      restoreMutation.error?.message ??
      (!isOnline ? OFFLINE_MESSAGE : null),

    openArchive,
    openRestore,
    closeArchive,
    closeRestore,
    confirmArchive,
    confirmRestore,
  }
}
