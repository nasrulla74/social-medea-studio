import {
  RefreshCw,
} from 'lucide-react'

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
  IconButton,
} from '@/components/common/IconButton'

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

export function ClientsPage() {
  const directory = useClientDirectory()

  const clients = useClients(
    directory.query
  )

  const statistics =
    useClientStatistics()

  const isRefreshing =
    clients.isFetching ||
    statistics.isFetching

  function refreshPage() {
    void Promise.all([
      clients.refetch(),
      statistics.refetch(),
    ])
  }

  return (
    <PageContainer>
      <PageHeader
        title="Clients"
        description="Manage clients and agency relationships."
        actions={
          <IconButton
            icon={RefreshCw}
            label="Refresh clients"
            disabled={isRefreshing}
            onClick={refreshPage}
          />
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
        data={clients.data}

        isPending={clients.isPending}
        isFetching={clients.isFetching}

        isPlaceholderData={
          clients.isPlaceholderData
        }

        isError={clients.isError}
        error={clients.error}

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
    </PageContainer>
  )
}
