import {
  createColumnHelper,
  Subscribe,
  rowSelectionFeature,
  columnVisibilityFeature,
  tableFeatures,
} from '@tanstack/react-table'

import type {
  ClientDirectoryItem,
} from '@social-medea/shared-types'

import { Checkbox } from '@/components/ui/checkbox'

import {
  ClientIdentity,
  ClientStatusBadge,
  ClientIndustryLabel,
  ClientTypeLabel,
} from '../common'

import { ClientRowActions } from './ClientRowActions'

import type {
  ClientRowActionHandlers,
} from './client-row-actions.types'

export const clientTableFeatures = tableFeatures({
  rowSelectionFeature,
  columnVisibilityFeature,
})

const columnHelper = createColumnHelper<
  typeof clientTableFeatures,
  ClientDirectoryItem
>()

export function createClientColumns(
  actions: ClientRowActionHandlers = {},
  actionsDisabled = false
) {
  return columnHelper.columns([
  columnHelper.display({
    id: 'selection',
    enableHiding: false,

    header: ({ table }) => (
      <Subscribe source={table.atoms.rowSelection}>
        {() => (
          <Checkbox
            disabled={
              !table.getRowModel().rows.some(
                (row) => row.getCanSelect()
              )
            }
            checked={table.getIsAllRowsSelected()}
            indeterminate={
              !table.getIsAllRowsSelected() &&
              table.getIsSomeRowsSelected()
            }
            onCheckedChange={(checked) => {
              table.toggleAllRowsSelected(checked)
            }}
            aria-label="Select all clients on this page"
          />
        )}
      </Subscribe>
    ),

    cell: ({ row }) => (
      <Subscribe
        source={row.table.atoms.rowSelection}
        selector={(selection) => selection[row.id]}
      >
        {(selected) => (
          <Checkbox
            checked={!!selected}
            disabled={!row.getCanSelect()}
            onCheckedChange={(checked) => {
              row.toggleSelected(checked)
            }}
            aria-label={`Select ${row.original.name}`}
          />
        )}
      </Subscribe>
    ),
  }),

  columnHelper.accessor('name', {
    header: 'Client',
    enableHiding: false,

    cell: ({ row }) => (
      <ClientIdentity client={row.original} />
    ),
  }),

  columnHelper.accessor('type', {
    header: 'Type',

    cell: ({ getValue }) => (
      <ClientTypeLabel type={getValue()} />
    ),
  }),

  columnHelper.accessor('industry', {
    header: 'Industry',

    cell: ({ getValue }) => (
      <ClientIndustryLabel
        industry={getValue()}
      />
    ),
  }),

  columnHelper.accessor('status', {
    header: 'Status',

    cell: ({ getValue }) => (
      <ClientStatusBadge
        status={getValue()}
      />
    ),
  }),

  columnHelper.accessor('brandCount', {
    header: 'Brands',

    cell: ({ getValue }) => (
      <span className="tabular-nums">
        {getValue()}
      </span>
    ),
  }),

  columnHelper.accessor('contactCount', {
    header: 'Contacts',

    cell: ({ getValue }) => (
      <span className="tabular-nums">
        {getValue()}
      </span>
    ),
  }),

  columnHelper.accessor('socialAccountCount', {
    header: 'Social',

    cell: ({ getValue }) => (
      <span className="tabular-nums">
        {getValue()}
      </span>
    ),
  }),

  columnHelper.accessor('activeServiceCount', {
    header: 'Services',

    cell: ({ getValue }) => (
      <span className="tabular-nums">
        {getValue()}
      </span>
    ),
  }),

  columnHelper.display({
    id: 'actions',
    header: 'Actions',
    enableHiding: false,
    cell: ({ row }) => (
      <ClientRowActions
        client={row.original}
        onView={actions.onView}
        onEdit={actions.onEdit}
        onArchive={actions.onArchive}
        onRestore={actions.onRestore}
        disabled={actionsDisabled}
      />
    ),
  }),
  ])
}

export const clientColumns = createClientColumns()
