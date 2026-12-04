import { useEffect, useState } from 'react'

import type {
  ClientListQuery,
  ClientStatus,
} from '@social-medea/shared-types'

import {
  useClientColumnVisibility,
} from './use-client-column-visibility'

import {
  createDefaultClientListQuery,
} from '../constants/client-options'

export function useClientDirectory() {
  const columns = useClientColumnVisibility()

  const [query, setQuery] = useState<ClientListQuery>(
    createDefaultClientListQuery
  )

  const [search, setSearch] = useState('')

  const [rowSelection, setRowSelection] =
    useState<Record<string, true>>({})

  useEffect(() => {
    const value = search.trim()

    if (value === (query.search ?? '')) return

    const timer = window.setTimeout(() => {
      setRowSelection({})

      setQuery((previous) => ({
        ...previous,
        search: value || undefined,
        page: 1,
      }))
    }, 300)

    return () => window.clearTimeout(timer)
  }, [search, query.search])

  function clearSelection() {
    setRowSelection({})
  }

  function updateFilters(filters: Partial<ClientListQuery>) {
    clearSelection()

    setQuery((previous) => ({
      ...previous,
      ...filters,
      page: 1,
    }))
  }

  function setPage(page: number) {
    clearSelection()

    setQuery((previous) => ({
      ...previous,
      page: Math.max(1, page),
    }))
  }

  function setPageSize(pageSize: number) {
    updateFilters({ pageSize })
  }

  function setStatus(status: ClientStatus | null) {
    updateFilters({
      statuses: status ? [status] : undefined,
      includeArchived: status === 'archived',
    })
  }

  function resetFilters() {
    clearSelection()
    setSearch('')
    setQuery(createDefaultClientListQuery())
  }

  const selectedStatus =
    query.statuses?.length === 1
      ? query.statuses[0]
      : null

  return {
    columns,
    query,
    search,
    setSearch,
    updateFilters,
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
