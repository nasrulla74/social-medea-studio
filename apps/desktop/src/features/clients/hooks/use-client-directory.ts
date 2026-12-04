import { useState } from 'react'

import {
  useClientColumnVisibility,
} from './use-client-column-visibility'

import type {
  ClientListQuery,
  ClientStatus,
} from '@social-medea/shared-types'

import {
  createDefaultClientListQuery,
} from '../constants/client-options'

export function useClientDirectory() {
  const columns = useClientColumnVisibility()

  const [query, setQuery] =
    useState<ClientListQuery>(
      createDefaultClientListQuery
    )

  const [rowSelection, setRowSelection] =
    useState<Record<string, true>>({})

  function clearSelection() {
    setRowSelection({})
  }

  function setPage(page: number) {
    clearSelection()

    setQuery((previous) => ({
      ...previous,
      page: Math.max(1, page),
    }))
  }

  function setPageSize(pageSize: number) {
    clearSelection()

    setQuery((previous) => ({
      ...previous,
      page: 1,
      pageSize,
    }))
  }

  function setStatus(
    status: ClientStatus | null
  ) {
    clearSelection()

    setQuery((previous) => ({
      ...previous,
      page: 1,
      statuses: status ? [status] : undefined,
      includeArchived: status === 'archived',
    }))
  }

  function resetFilters() {
    clearSelection()

    setQuery(
      createDefaultClientListQuery()
    )
  }

  const selectedStatus =
    query.statuses?.length === 1
      ? query.statuses[0]
      : null

  return {
    columns,
    query,
    selectedStatus,
    rowSelection,
    setRowSelection,
    clearSelection,
    setPage,
    setPageSize,
    setStatus,
    resetFilters,
  }
}
