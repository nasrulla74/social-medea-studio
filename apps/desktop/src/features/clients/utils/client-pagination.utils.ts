import type {
  PaginationMeta,
} from '@social-medea/shared-types'

export const CLIENT_PAGE_SIZES = [
  10,
  25,
  50,
  100,
] as const

export function getClientPaginationState(
  meta: PaginationMeta
) {
  const pageCount = Math.max(1, meta.totalPages)

  const currentPage = Math.min(
    Math.max(1, meta.page),
    pageCount
  )

  const isValidPage =
    meta.page >= 1 &&
    meta.page <= meta.totalPages

  const hasRecords =
    meta.totalItems > 0 && isValidPage

  const firstItem = hasRecords
    ? (meta.page - 1) * meta.pageSize + 1
    : 0

  const lastItem = hasRecords
    ? Math.min(
        meta.page * meta.pageSize,
        meta.totalItems
      )
    : 0

  const canGoPrevious =
    meta.totalItems > 0 &&
    meta.page > 1 &&
    (
      meta.hasPreviousPage ||
      meta.page > pageCount
    )

  const canGoNext =
    meta.totalItems > 0 &&
    meta.hasNextPage &&
    meta.page < pageCount

  const previousPage =
    meta.page > pageCount
      ? pageCount
      : Math.max(1, currentPage - 1)

  const nextPage = Math.min(
    pageCount,
    currentPage + 1
  )

  return {
    firstItem,
    lastItem,
    pageCount,
    currentPage,
    canGoPrevious,
    canGoNext,
    previousPage,
    nextPage,
  }
}
