import { useState } from 'react'

import {
  OperationNotification,
} from '@/components/common/OperationNotification'

import { Archive } from 'lucide-react'

import { Button } from '@/components/ui/button'

import {
  ClientRestoreDialog,
} from '../components/directory/ClientRestoreDialog'

import {
  useClientLifecycle,
} from '../hooks/use-client-lifecycle'

import {
  ClientArchiveDialog,
} from '../components/directory/ClientArchiveDialog'

import type {
  ClientRowActionHandlers,
} from '../components/directory/client-row-actions.types'

import {
  reconcileClientSelection,
} from '../utils/client-selection.utils'

import {
  PageContainer,
} from '@/components/layout/PageContainer'

import {
  PageHeader,
} from '@/components/layout/PageHeader'

import {
  LoadingState,
} from '@/components/common/LoadingState'

import {
  ErrorState,
} from '@/components/common/ErrorState'

import {
  useClients,
  useClientStatistics,
} from '../hooks/use-client-queries'

import {
  useClientDirectory,
} from '../hooks/use-client-directory'

import {
  ClientStatistics,
} from '../components/directory/ClientStatistics'

import {
  ClientDirectoryPanel,
} from '../components/directory/ClientDirectoryPanel'

import {
  ClientSearch,
  ClientFilterMenu,
  ClientSortMenu,
  ClientActiveFilters,
} from '../components/directory/ClientDirectoryControls'

export function ClientsPage() {
  const directory = useClientDirectory()

  const lifecycle = useClientLifecycle()

  const rowActions: ClientRowActionHandlers = {
    onView: (client) => {
      console.info('[Client action] View:', client.id)
    },
    onEdit: (client) => {
      console.info('[Client action] Edit:', client.id)
    },
    onArchive: lifecycle.openArchive,
    onRestore: lifecycle.openRestore,
  }

  const clients = useClients(
    directory.query
  )

  const statistics =
    useClientStatistics()

  const [previousData, setPreviousData] =
    useState<typeof clients.data>(undefined)

  if (
    clients.isSuccess &&
    !clients.isPlaceholderData &&
    clients.data !== previousData
  ) {
    setPreviousData(clients.data)

    const lastValidPage = Math.max(
      1,
      clients.data.meta.totalPages
    )

    if (clients.data.meta.page > lastValidPage) {
      directory.setPage(lastValidPage)
    } else {
      directory.setRowSelection((selection) =>
        reconcileClientSelection(
          selection,
          clients.data.items
        )
      )
    }
  }

  function refreshPage() {
    void Promise.all([
      clients.refetch(),
      statistics.refetch(),
    ])
  }

  return (
    <PageContainer className="min-h-0 flex-1">
      <PageHeader
        title="Clients"
        description="Manage clients and agency relationships."
        actions={
          <Button
            type="button"
            variant={
              directory.selectedStatus === 'archived'
                ? 'secondary'
                : 'outline'
            }
            size="sm"
            disabled={lifecycle.isPending}
            aria-pressed={
              directory.selectedStatus === 'archived'
            }
            onClick={() => {
              directory.setStatus(
                directory.selectedStatus === 'archived'
                  ? null
                  : 'archived'
              )
            }}
          >
            <Archive className="size-3.5" />
            Archived clients
          </Button>
        }
      />

      {statistics.isPending ? (
        <LoadingState
          compact
          title="Loading client statistics..."
        />
      ) : statistics.isError ? (
        <ErrorState
          compact
          title="Unable to load statistics"
          description={
            statistics.error?.message
          }
          onRetry={() => {
            void statistics.refetch()
          }}
        />
      ) : statistics.data ? (
        <ClientStatistics
          statistics={statistics.data}
          selectedStatus={
            directory.selectedStatus
          }
          onStatusSelect={
            directory.setStatus
          }
        />
      ) : null}

      <ClientDirectoryPanel
        searchControl={
          <ClientSearch
            value={directory.search}
            onChange={directory.setSearch}
            disabled={lifecycle.isPending}
          />
        }
        filterControl={
          <ClientFilterMenu
            query={directory.query}
            onChange={directory.updateFilters}
            disabled={lifecycle.isPending}
          />
        }
        sortControl={
          <ClientSortMenu
            query={directory.query}
            onChange={directory.updateFilters}
            disabled={lifecycle.isPending}
          />
        }
        activeFilters={
          <ClientActiveFilters
            query={directory.query}
            onChange={directory.updateFilters}
            disabled={lifecycle.isPending}
          />
        }
        actions={rowActions}
        actionsDisabled={lifecycle.isPending}
        columns={directory.columns}
        data={clients.data}
        onClearSelection={directory.clearSelection}
        rowSelection={directory.rowSelection}
        onRowSelectionChange={directory.setRowSelection}

        isPending={clients.isPending}
        isFetching={clients.isFetching}

        isPlaceholderData={
          clients.isPlaceholderData
        }

        isError={clients.isError}
        error={clients.error}

        onRefresh={refreshPage}

        onRetry={() => {
          void clients.refetch()
        }}

        onResetFilters={
          directory.resetFilters
        }

        onPageChange={
          directory.setPage
        }

        onPageSizeChange={
          directory.setPageSize
        }
      />
      {lifecycle.archiveTarget && (
        <ClientArchiveDialog
          key={lifecycle.archiveTarget.id}
          client={lifecycle.archiveTarget}
          open={true}
          isPending={lifecycle.isArchiving}
          isOnline={lifecycle.isOnline}
          isPaused={lifecycle.isArchivePaused}
          error={lifecycle.archiveError}
          onOpenChange={(open) => {
            if (!open) lifecycle.closeArchive()
          }}
          onConfirm={(request) => {
            void lifecycle.confirmArchive(request)
          }}
        />
      )}
      {lifecycle.restoreTarget && (
        <ClientRestoreDialog
          key={lifecycle.restoreTarget.id}
          client={lifecycle.restoreTarget}
          open={true}
          isPending={lifecycle.isRestoring}
          isOnline={lifecycle.isOnline}
          isPaused={lifecycle.isRestorePaused}
          error={lifecycle.restoreError}
          onOpenChange={(open) => {
            if (!open) lifecycle.closeRestore()
          }}
          onConfirm={(request) => {
            void lifecycle.confirmRestore(request)
          }}
        />
      )}
      {lifecycle.feedback && (
        <OperationNotification
          key={lifecycle.feedback.id}
          feedback={lifecycle.feedback}
          onDismiss={lifecycle.dismissFeedback}
        />
      )}
    </PageContainer>
  )
}
