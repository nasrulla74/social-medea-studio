import type {
  ReactNode,
  Dispatch,
  SetStateAction,
} from 'react'

import {
  Users,
  LoaderCircle,
} from 'lucide-react'

import type {
  ClientDirectoryItem,
  PaginatedResponse,
} from '@social-medea/shared-types'

import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

import {
  EmptyState,
} from '@/components/common/EmptyState'

import {
  LoadingState,
} from '@/components/common/LoadingState'

import {
  ErrorState,
} from '@/components/common/ErrorState'

import {
  ClientDirectoryTable,
} from './ClientDirectoryTable'

import {
  ClientDirectoryPagination,
} from './ClientDirectoryPagination'

import {
  ClientDirectoryToolbar,
} from './ClientDirectoryToolbar'

import {
  ClientColumnVisibilityMenu,
} from './ClientColumnVisibilityMenu'

import type {
  useClientColumnVisibility,
} from '../../hooks/use-client-column-visibility'

import type {
  ClientRowActionHandlers,
} from './client-row-actions.types'

interface ClientDirectoryPanelProps {
  searchControl?: ReactNode
  filterControl?: ReactNode
  sortControl?: ReactNode
  activeFilters?: ReactNode
  actions?: ClientRowActionHandlers
  actionsDisabled?: boolean
  columns?: ReturnType<typeof useClientColumnVisibility>
  data?: PaginatedResponse<ClientDirectoryItem>

  onClearSelection?: () => void
  rowSelection?: Record<string, true>
  onRowSelectionChange?: Dispatch<
    SetStateAction<Record<string, true>>
  >

  isPending: boolean
  isFetching: boolean
  isPlaceholderData: boolean
  isError: boolean
  error: Error | null

  onRefresh?: () => void
  onRetry: () => void
  onResetFilters: () => void
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
}

export function ClientDirectoryPanel({
  searchControl,
  filterControl,
  sortControl,
  activeFilters,
  actions,
  actionsDisabled = false,
  columns,
  data,
  onClearSelection,
  rowSelection,
  onRowSelectionChange,
  isPending,
  isFetching,
  isPlaceholderData,
  isError,
  error,
  onRefresh,
  onRetry,
  onResetFilters,
  onPageChange,
  onPageSizeChange,
}: ClientDirectoryPanelProps) {
  return (
    <Card className="flex min-h-0 min-w-0 flex-1 flex-col gap-0 overflow-hidden rounded-md bg-card p-0 text-card-foreground shadow-none">
      <div className="flex min-h-11 min-w-0 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-3 py-1.5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-[14px] font-semibold">
            Client Directory
          </h2>

          <span className="text-[11px] text-muted-foreground">
            {data
              ? `${data.meta.totalItems} matching clients`
              : 'Manage client relationships'}
          </span>
        </div>

        {isFetching && (
          <div
            role="status"
            className="ml-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] text-muted-foreground"
          >
            <LoaderCircle
              className="size-3.5 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />

            Refreshing
          </div>
        )}
      </div>

      <ClientDirectoryToolbar
        searchControl={searchControl}
        filterControl={filterControl}
        sortControl={sortControl}
        columnsControl={
          columns ? (
            <ClientColumnVisibilityMenu
              visibility={columns.columnVisibility}
              onVisibilityChange={columns.setColumnVisible}
              onReset={columns.resetColumnVisibility}
            />
          ) : undefined
        }
        selectedCount={
          isPlaceholderData || isPending || isError
            ? 0
            : data?.items.filter(
                (client) => rowSelection?.[client.id]
              ).length ?? 0
        }
        onClearSelection={onClearSelection}
        onRefresh={onRefresh ?? onRetry}
        onReset={onResetFilters}
        isRefreshing={isFetching}
      />

      {activeFilters}

      {isPending ? (
        <div className="min-h-0 flex-1 overflow-auto p-3">
          <LoadingState
            title="Loading clients..."
            description="Retrieving client records."
          />
        </div>
      ) : isError ? (
        <div className="min-h-0 flex-1 overflow-auto p-3">
          <ErrorState
            title="Unable to load clients"
            description={
              error?.message ??
              'Please try again.'
            }
            onRetry={onRetry}
          />
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="min-h-0 flex-1 overflow-auto p-3">
          <EmptyState
            icon={Users}
            title="No clients found"
            description="Try resetting the current filters."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onResetFilters}
              >
                Reset filters
              </Button>
            }
          />
        </div>
      ) : (
        <ClientDirectoryTable
          actions={actions}
          actionsDisabled={actionsDisabled}
          clients={data.items}
          columnVisibility={columns?.columnVisibility}
          onColumnVisibilityChange={columns?.setColumnVisibility}
          rowSelection={rowSelection}
          onRowSelectionChange={onRowSelectionChange}
          isRefreshing={
            isFetching || isPlaceholderData
          }
        />
      )}

      {data && !isPending && !isError && (
        <ClientDirectoryPagination
          meta={data.meta}
          disabled={
            isPlaceholderData || isFetching
          }
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      )}
    </Card>
  )
}
