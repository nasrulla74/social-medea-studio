import { useCallback, useMemo } from 'react'

import { useLocalStorage } from '@/hooks/useLocalStorage'

import {
  CLIENT_COLUMN_STORAGE_KEY,
  CLIENT_HIDEABLE_COLUMNS,
  type ClientColumnId,
} from '../constants/client-columns.config'

import {
  createDefaultColumnVisibility,
  sanitizeColumnVisibility,
  isClientColumnVisible,
  type ClientColumnVisibility,
} from '../utils/client-column-visibility.utils'

type VisibilityUpdater =
  | ClientColumnVisibility
  | ((
      previous: ClientColumnVisibility
    ) => ClientColumnVisibility)

export function useClientColumnVisibility() {
  const [storedVisibility, setStoredVisibility] =
    useLocalStorage<ClientColumnVisibility>(
      CLIENT_COLUMN_STORAGE_KEY,
      createDefaultColumnVisibility()
    )

  const columnVisibility = useMemo(
    () => sanitizeColumnVisibility(storedVisibility),
    [storedVisibility]
  )

  const setColumnVisibility = useCallback(
    (updater: VisibilityUpdater) => {
      setStoredVisibility((previous) => {
        const current =
          sanitizeColumnVisibility(previous)

        const next =
          typeof updater === 'function'
            ? updater(current)
            : updater

        return sanitizeColumnVisibility(next)
      })
    },
    [setStoredVisibility]
  )

  const setColumnVisible = useCallback(
    (columnId: ClientColumnId, visible: boolean) => {
      setColumnVisibility((previous) => ({
        ...previous,
        [columnId]: visible,
      }))
    },
    [setColumnVisibility]
  )

  const toggleColumn = useCallback(
    (columnId: ClientColumnId) => {
      setColumnVisibility((previous) => ({
        ...previous,
        [columnId]: !isClientColumnVisible(
          previous,
          columnId
        ),
      }))
    },
    [setColumnVisibility]
  )

  const resetColumnVisibility = useCallback(
    () => {
      setColumnVisibility(
        createDefaultColumnVisibility()
      )
    },
    [setColumnVisibility]
  )

  const hiddenColumnCount =
    CLIENT_HIDEABLE_COLUMNS.filter(
      (column) =>
        !isClientColumnVisible(
          columnVisibility,
          column.id
        )
    ).length

  return {
    columnVisibility,
    setColumnVisibility,
    setColumnVisible,
    toggleColumn,
    resetColumnVisibility,
    hiddenColumnCount,
    hasHiddenColumns: hiddenColumnCount > 0,
  }
}
