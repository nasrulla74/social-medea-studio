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

interface ClientDirectoryPaginationProps {
  meta: PaginationMeta
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
  disabled?: boolean
}

const PAGE_SIZES = [10, 25, 50, 100]

export function ClientDirectoryPagination({
  meta,
  onPageChange,
  onPageSizeChange,
  disabled = false,
}: ClientDirectoryPaginationProps) {
  const firstItem =
    meta.totalItems === 0 ||
    meta.page > meta.totalPages
      ? 0
      : (meta.page - 1) * meta.pageSize + 1

  const lastItem =
    firstItem === 0
      ? 0
      : Math.min(
          meta.page * meta.pageSize,
          meta.totalItems
        )

  const pageCount =
    Math.max(1, meta.totalPages)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 py-2">
      <span className="text-[11px] text-muted-foreground">
        Showing {firstItem}–{lastItem} of{' '}
        {meta.totalItems} clients
      </span>

      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
          Rows

          <select
            value={meta.pageSize}
            disabled={disabled}
            onChange={(event) =>
              onPageSizeChange(
                Number(event.target.value)
              )
            }
            className="h-7 rounded-md border border-input bg-background px-2 text-[12px] text-foreground"
          >
            {PAGE_SIZES.map((size) => (
              <option
                key={size}
                value={size}
              >
                {size}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-0.5">
          <IconButton
            icon={ChevronsLeft}
            label="First page"
            disabled={
              disabled || !meta.hasPreviousPage
            }
            onClick={() => onPageChange(1)}
          />

          <IconButton
            icon={ChevronLeft}
            label="Previous page"
            disabled={
              disabled || !meta.hasPreviousPage
            }
            onClick={() =>
              onPageChange(meta.page - 1)
            }
          />

          <span
            className="min-w-[75px] text-center text-[11px] tabular-nums"
            aria-live="polite"
          >
            Page {meta.page} of {pageCount}
          </span>

          <IconButton
            icon={ChevronRight}
            label="Next page"
            disabled={
              disabled || !meta.hasNextPage
            }
            onClick={() =>
              onPageChange(meta.page + 1)
            }
          />

          <IconButton
            icon={ChevronsRight}
            label="Last page"
            disabled={
              disabled || !meta.hasNextPage
            }
            onClick={() =>
              onPageChange(pageCount)
            }
          />
        </div>
      </div>
    </div>
  )
}
