import {
  createColumnHelper,
  tableFeatures,
} from '@tanstack/react-table'

import type {
  ClientDirectoryItem,
} from '@social-medea/shared-types'

import {
  ClientIdentity,
  ClientStatusBadge,
  ClientIndustryLabel,
  ClientTypeLabel,
} from '../common'

export const clientTableFeatures = tableFeatures({})

const columnHelper = createColumnHelper<
  typeof clientTableFeatures,
  ClientDirectoryItem
>()

export const clientColumns = columnHelper.columns([
  columnHelper.accessor('name', {
    header: 'Client',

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
])
