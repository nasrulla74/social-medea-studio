import {
  useTable,
} from '@tanstack/react-table'

import type {
  ClientDirectoryItem,
} from '@social-medea/shared-types'

import { cn } from '@/lib/utils'

import {
  clientColumns,
  clientTableFeatures,
} from './client-columns'

interface ClientDirectoryTableProps {
  clients: ClientDirectoryItem[]
  isRefreshing?: boolean
}

const columnWidths: Record<string, number> = {
  name: 240,
  type: 90,
  industry: 150,
  status: 100,
  brandCount: 65,
  contactCount: 70,
  socialAccountCount: 65,
  activeServiceCount: 70,
}

export function ClientDirectoryTable({
  clients,
  isRefreshing = false,
}: ClientDirectoryTableProps) {
  const table = useTable({
    features: clientTableFeatures,
    columns: clientColumns,
    data: clients,
    getRowId: (row) => row.id,
  })

  return (
    <div
      className="overflow-x-auto"
      aria-busy={isRefreshing}
    >
      <table
        aria-label="Client directory"
        className={cn(
          'w-full min-w-[850px] border-collapse',
          'text-left text-[12px]',
          isRefreshing && 'opacity-70'
        )}
      >
        <thead className="bg-muted/60">
          {table.getHeaderGroups().map(
            (headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map(
                  (header) => (
                    <th
                      key={header.id}
                      scope="col"
                      colSpan={header.colSpan}
                      className={cn(
                        'h-9 whitespace-nowrap',
                        'border-b border-border px-3',
                        'font-medium text-muted-foreground'
                      )}
                      style={{
                        width:
                          columnWidths[header.column.id],
                      }}
                    >
                      {header.isPlaceholder ? null : (
                        <table.FlexRender
                          header={header}
                        />
                      )}
                    </th>
                  )
                )}
              </tr>
            )
          )}
        </thead>

        <tbody>
          {table.getRowModel().rows.map(
            (row) => (
              <tr
                key={row.id}
                className={cn(
                  'border-b border-border',
                  'last:border-b-0',
                  'transition-colors hover:bg-muted/40'
                )}
              >
                {row.getAllCells().map(
                  (cell) => (
                    <td
                      key={cell.id}
                      className="h-12 px-3 py-1.5 align-middle"
                    >
                      <table.FlexRender
                        cell={cell}
                      />
                    </td>
                  )
                )}
              </tr>
            )
          )}
        </tbody>
      </table>
    </div>
  )
}
