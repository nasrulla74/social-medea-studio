interface ClientColumnConfig {
  id: string
  label: string
  width: number
  canHide: boolean
}

export const CLIENT_COLUMN_CONFIG = [
  {
    id: 'selection',
    label: 'Selection',
    width: 40,
    canHide: false,
  },
  {
    id: 'name',
    label: 'Client',
    width: 240,
    canHide: false,
  },
  {
    id: 'type',
    label: 'Type',
    width: 90,
    canHide: true,
  },
  {
    id: 'industry',
    label: 'Industry',
    width: 150,
    canHide: true,
  },
  {
    id: 'status',
    label: 'Status',
    width: 100,
    canHide: true,
  },
  {
    id: 'brandCount',
    label: 'Brands',
    width: 65,
    canHide: true,
  },
  {
    id: 'contactCount',
    label: 'Contacts',
    width: 70,
    canHide: true,
  },
  {
    id: 'socialAccountCount',
    label: 'Social',
    width: 65,
    canHide: true,
  },
  {
    id: 'activeServiceCount',
    label: 'Services',
    width: 70,
    canHide: true,
  },
  {
    id: 'actions',
    label: 'Actions',
    width: 128,
    canHide: false,
  },
] as const satisfies readonly ClientColumnConfig[]

export type ClientColumnId =
  (typeof CLIENT_COLUMN_CONFIG)[number]['id']

export const CLIENT_COLUMN_WIDTHS: Record<string, number> =
  Object.fromEntries(
    CLIENT_COLUMN_CONFIG.map(
      (column) => [column.id, column.width]
    )
  )

export const CLIENT_HIDEABLE_COLUMNS =
  CLIENT_COLUMN_CONFIG.filter(
    (column) => column.canHide
  )

export const CLIENT_COLUMN_STORAGE_KEY =
  'social-medea-client-columns-v1'
