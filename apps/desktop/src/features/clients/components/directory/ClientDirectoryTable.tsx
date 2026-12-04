import { useMemo } from 'react'

import './client-directory-table.css'

import type {
  Dispatch,
  SetStateAction,
} from 'react'

import {
  useTable,
} from '@tanstack/react-table'

import type {
  ClientDirectoryItem,
} from '@social-medea/shared-types'

import { cn } from '@/lib/utils'

import {
  isPinnedColumn,
  getClientColumnPinningStyle,
} from '../../utils/client-column-pinning.utils'

import {
  sanitizeColumnVisibility,
  type ClientColumnVisibility,
} from '../../utils/client-column-visibility.utils'

import {
  CLIENT_COLUMN_WIDTHS,
} from '../../constants/client-columns.config'

import {
  createClientColumns,
  clientTableFeatures,
} from './client-columns'

import type {
  ClientRowActionHandlers,
} from './client-row-actions.types'

interface ClientDirectoryTableProps {
  actions?: ClientRowActionHandlers
  actionsDisabled?: boolean
  clients: ClientDirectoryItem[]
  columnVisibility?: ClientColumnVisibility
  onColumnVisibilityChange?: Dispatch<
    SetStateAction<ClientColumnVisibility>
  >
  isRefreshing?: boolean
  rowSelection?: Record<string, true>
  onRowSelectionChange?: Dispatch<
    SetStateAction<Record<string, true>>
  >
}

export function ClientDirectoryTable({
  actions,
  actionsDisabled = false,
  clients,
  columnVisibility,
  onColumnVisibilityChange,
  isRefreshing = false,
  rowSelection,
  onRowSelectionChange,
}: ClientDirectoryTableProps) {
  const columns = useMemo(
    () =>
      createClientColumns(
        actions,
        actionsDisabled || isRefreshing
      ),
    [actions, actionsDisabled, isRefreshing]
  )

  const table = useTable({
    features: clientTableFeatures,
    columns,
    data: clients,
    getRowId: (row) => row.id,

    enableRowSelection: !isRefreshing,
    enableMultiRowSelection: true,
    enableSubRowSelection: false,
    enableRowRangeSelection: false,

    state: {
      ...(rowSelection !== undefined &&
      onRowSelectionChange
        ? { rowSelection }
        : {}),

      ...(columnVisibility !== undefined
        ? {
            columnVisibility:
              sanitizeColumnVisibility(columnVisibility),
          }
        : {}),
    },

    ...(rowSelection !== undefined &&
    onRowSelectionChange
      ? { onRowSelectionChange }
      : {}),

    ...(onColumnVisibilityChange
      ? { onColumnVisibilityChange }
      : {}),
  })

  const visibleColumns =
    table.getVisibleLeafColumns()

  const minimumTableWidth =
    visibleColumns.reduce(
      (total, column) =>
        total + (CLIENT_COLUMN_WIDTHS[column.id] ?? 100),
      0
    )

  return (
    <div
      className="relative isolate min-h-0 min-w-0 flex-1 overflow-auto"
      aria-busy={isRefreshing}
    >
      <table
        aria-label="Client directory"
        style={{ minWidth: minimumTableWidth }}
        className={cn(
          'client-directory-table w-full table-fixed border-separate border-spacing-0',
          'text-left text-[12px]',
          isRefreshing && 'opacity-70'
        )}
      >
        <colgroup>
          {visibleColumns.map((column) => (
            <col
              key={column.id}
              style={{
                width:
                  column.id === 'name'
                    ? undefined
                    : CLIENT_COLUMN_WIDTHS[column.id] ?? 100,
              }}
            />
          ))}
        </colgroup>

        <thead>
          {table.getHeaderGroups().map(
            (headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map(
                  (header) => (
                    <th
                      key={header.id}
                      scope="col"
                      colSpan={header.colSpan}
                      style={getClientColumnPinningStyle(
                        header.column.id
                      )}
                      className={cn(
                        'sticky top-0 z-30 h-9 whitespace-nowrap bg-muted',
                        'overflow-hidden border-b border-border px-3',
                        'font-medium text-muted-foreground',
                        isPinnedColumn(header.column.id) &&
                          'z-40',
                        header.column.id === 'name' &&
                          'border-r border-border',
                        header.column.id === 'actions' &&
                          'border-l border-border text-right'
                      )}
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
                className="group"
                data-selected={row.getIsSelected()}
              >
                {row.getVisibleCells().map(
                  (cell) => (
                    <td
                      key={cell.id}
                      style={getClientColumnPinningStyle(
                        cell.column.id
                      )}
                      className={cn(
                        'h-12 border-b border-border py-1.5 align-middle group-last:border-b-0',
                        cell.column.id === 'actions'
                          ? 'px-2'
                          : 'px-3',
                        isPinnedColumn(cell.column.id) &&
                          'z-20',
                        cell.column.id === 'name' &&
                          'border-r border-border',
                        cell.column.id === 'actions' &&
                          'border-l border-border',
                        cell.column.id !== 'actions' &&
                          cell.column.id !== 'selection' &&
                          'overflow-hidden'
                      )}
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
