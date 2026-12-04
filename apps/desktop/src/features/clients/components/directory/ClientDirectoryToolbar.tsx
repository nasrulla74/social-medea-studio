import type { ReactNode } from 'react'
import { X } from 'lucide-react'

import {
  RefreshCw,
  RotateCcw,
  ListFilter,
  ArrowDownUp,
  Plus,
} from 'lucide-react'

import { IconButton } from '@/components/common/IconButton'
import { Button } from '@/components/ui/button'

interface ClientDirectoryToolbarProps {
  selectedCount?: number
  onClearSelection?: () => void
  searchControl?: ReactNode
  filterControl?: ReactNode
  sortControl?: ReactNode

  onRefresh: () => void
  onReset: () => void

  onFilter?: () => void
  onSort?: () => void
  columnsControl?: ReactNode
  onAdd?: () => void

  isRefreshing?: boolean
  disabled?: boolean
}

export function ClientDirectoryToolbar({
  selectedCount = 0,
  onClearSelection,
  searchControl,
  filterControl,
  sortControl,
  onRefresh,
  onReset,
  onFilter,
  onSort,
  columnsControl,
  onAdd,
  isRefreshing = false,
  disabled = false,
}: ClientDirectoryToolbarProps) {
  return (
    <div
      role="group"
      aria-label="Client directory actions"
      className="flex min-h-10 min-w-0 shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-border bg-card px-2 py-1 text-card-foreground"
    >
      <div className="flex min-w-0 flex-[1_1_auto] flex-wrap items-center gap-1">
        {searchControl}
        {filterControl}
        {sortControl}

        {selectedCount > 0 && (
          <div className="flex shrink-0 items-center gap-1 rounded-md bg-muted pl-2 text-foreground">
            <span
              aria-live="polite"
              className="whitespace-nowrap text-xs font-medium tabular-nums"
            >
              {selectedCount} selected
            </span>

            {onClearSelection && (
              <IconButton
                icon={X}
                label="Clear selection"
                onClick={onClearSelection}
                className="size-7"
              />
            )}
          </div>
        )}

        {onFilter && (
          <IconButton
            icon={ListFilter}
            label="Filter clients"
            onClick={onFilter}
            disabled={disabled}
          />
        )}

        {onSort && (
          <IconButton
            icon={ArrowDownUp}
            label="Sort clients"
            onClick={onSort}
            disabled={disabled}
          />
        )}
      </div>

      <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1">
        {columnsControl}

        <IconButton
          icon={RotateCcw}
          label="Reset filters"
          onClick={onReset}
          disabled={disabled}
        />

        <IconButton
          icon={RefreshCw}
          label="Refresh clients"
          onClick={onRefresh}
          disabled={disabled || isRefreshing}
          className={
            isRefreshing
              ? '[&_svg]:animate-spin motion-reduce:[&_svg]:animate-none'
              : ''
          }
        />

        {onAdd && (
          <Button
            type="button"
            size="sm"
            onClick={onAdd}
            disabled={disabled}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add Client
          </Button>
        )}
      </div>
    </div>
  )
}
