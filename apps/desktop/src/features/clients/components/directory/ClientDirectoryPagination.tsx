import {
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
} from 'lucide-react'

import type {
  PaginationMeta,
} from '@social-medea/shared-types'

import {
  IconButton,
} from '@/components/common/IconButton'

import {
  CLIENT_PAGE_SIZES,
  getClientPaginationState,
} from '../../utils/client-pagination.utils'

interface ClientDirectoryPaginationProps {
  meta: PaginationMeta
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
  disabled?: boolean
}

export function ClientDirectoryPagination({
  meta,
  onPageChange,
  onPageSizeChange,
  disabled = false,
}: ClientDirectoryPaginationProps) {
  const {
    firstItem,
    lastItem,
    pageCount,
    currentPage,
    canGoPrevious,
    canGoNext,
    previousPage,
    nextPage,
  } = getClientPaginationState(meta)

  return (
    <div className="flex min-h-10 min-w-0 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border bg-card px-3 py-1 text-card-foreground">
      <span className="min-w-0 text-[11px] tabular-nums text-muted-foreground">
        Showing {firstItem}–{lastItem} of{' '}
        {meta.totalItems}{' '}
        {meta.totalItems === 1 ? 'client' : 'clients'}
      </span>

      <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-1">
        <label className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] text-muted-foreground">
          Rows

          <select
            value={meta.pageSize}
            disabled={disabled}
            onChange={(event) =>
              onPageSizeChange(
                Number(event.target.value)
              )
            }
            className="h-7 rounded-md border border-input bg-background px-2 text-[12px] text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            {CLIENT_PAGE_SIZES.map((size) => (
              <option
                key={size}
                value={size}
              >
                {size}
              </option>
            ))}
          </select>
        </label>

        <nav
          aria-label="Client directory pagination"
          className="flex shrink-0 items-center gap-0.5"
        >
          <IconButton
            icon={ChevronsLeft}
            label="First page"
            disabled={
              disabled || !canGoPrevious
            }
            onClick={() => onPageChange(1)}
          />

          <IconButton
            icon={ChevronLeft}
            label="Previous page"
            disabled={
              disabled || !canGoPrevious
            }
            onClick={() =>
              onPageChange(previousPage)
            }
          />

          <span
            className="min-w-[80px] whitespace-nowrap text-center text-[11px] tabular-nums"
            aria-live="polite"
          >
            Page {currentPage} of {pageCount}
          </span>

          <IconButton
            icon={ChevronRight}
            label="Next page"
            disabled={
              disabled || !canGoNext
            }
            onClick={() =>
              onPageChange(nextPage)
            }
          />

          <IconButton
            icon={ChevronsRight}
            label="Last page"
            disabled={
              disabled || !canGoNext
            }
            onClick={() =>
              onPageChange(pageCount)
            }
          />
        </nav>
      </div>
    </div>
  )
}
