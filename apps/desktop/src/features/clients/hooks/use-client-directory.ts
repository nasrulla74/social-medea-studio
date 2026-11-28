import { useState } from 'react'

import type {
  ClientListQuery,
  ClientStatus,
} from '@social-medea/shared-types'

import {
  createDefaultClientListQuery,
} from '../constants/client-options'

export function useClientDirectory() {
  const [query, setQuery] =
    useState<ClientListQuery>(
      createDefaultClientListQuery
    )

  function setPage(page: number) {
    setQuery((previous) => ({
      ...previous,
      page: Math.max(1, page),
    }))
  }

  function setPageSize(pageSize: number) {
    setQuery((previous) => ({
      ...previous,
      page: 1,
      pageSize,
    }))
  }

  function setStatus(
    status: ClientStatus | null
  ) {
    setQuery((previous) => ({
      ...previous,
      page: 1,
      statuses: status ? [status] : undefined,
      includeArchived: status === 'archived',
    }))
  }

  function resetFilters() {
    setQuery(
      createDefaultClientListQuery()
    )
  }

  const selectedStatus =
    query.statuses?.length === 1
      ? query.statuses[0]
      : null

  return {
    query,
    selectedStatus,
    setPage,
    setPageSize,
    setStatus,
    resetFilters,
  }
}
