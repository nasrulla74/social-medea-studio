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

interface ClientDirectoryPanelProps {
  data?: PaginatedResponse<ClientDirectoryItem>

  isPending: boolean
  isFetching: boolean
  isPlaceholderData: boolean
  isError: boolean
  error: Error | null

  onRetry: () => void
  onResetFilters: () => void
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
}

export function ClientDirectoryPanel({
  data,
  isPending,
  isFetching,
  isPlaceholderData,
  isError,
  error,
  onRetry,
  onResetFilters,
  onPageChange,
  onPageSizeChange,
}: ClientDirectoryPanelProps) {
  return (
    <Card className="min-w-0 gap-0 overflow-hidden rounded-md p-0 shadow-none">
      <div className="flex min-h-12 items-center justify-between gap-3 border-b border-border px-3 py-2">
        <div className="flex flex-col gap-0.5">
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
            className="flex items-center gap-2 text-[11px] text-muted-foreground"
          >
            <LoaderCircle
              className="size-3.5 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />

            Refreshing
          </div>
        )}
      </div>

      {isPending ? (
        <div className="p-3">
          <LoadingState
            title="Loading clients..."
            description="Retrieving client records."
          />
        </div>
      ) : isError ? (
        <div className="p-3">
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
        <div className="p-3">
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
        <>
          <ClientDirectoryTable
            clients={data.items}
            isRefreshing={isFetching}
          />

          <ClientDirectoryPagination
            meta={data.meta}
            disabled={
              isPlaceholderData || isFetching
            }
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
          />
        </>
      )}
    </Card>
  )
}
