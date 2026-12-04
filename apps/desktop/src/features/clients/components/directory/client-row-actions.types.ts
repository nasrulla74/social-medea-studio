import type {
  ClientDirectoryItem,
} from '@social-medea/shared-types'

export type ClientRowAction =
  | 'view'
  | 'edit'
  | 'archive'
  | 'restore'

export type ClientRowActionHandler = (
  client: ClientDirectoryItem
) => void

export interface ClientRowActionHandlers {
  onView?: ClientRowActionHandler
  onEdit?: ClientRowActionHandler
  onArchive?: ClientRowActionHandler
  onRestore?: ClientRowActionHandler
}

export interface ClientRowActionTarget {
  action: ClientRowAction
  client: ClientDirectoryItem
}
