import {
  Eye,
  Pencil,
  Archive,
  ArchiveRestore,
} from 'lucide-react'

import type {
  ClientDirectoryItem,
} from '@social-medea/shared-types'

import {
  IconButton,
} from '@/components/common/IconButton'

interface ClientRowActionsProps {
  client: ClientDirectoryItem

  onView?: (
    client: ClientDirectoryItem
  ) => void

  onEdit?: (
    client: ClientDirectoryItem
  ) => void

  onArchive?: (
    client: ClientDirectoryItem
  ) => void

  onRestore?: (
    client: ClientDirectoryItem
  ) => void

  disabled?: boolean
}

export function ClientRowActions({
  client,
  onView,
  onEdit,
  onArchive,
  onRestore,
  disabled = false,
}: ClientRowActionsProps) {
  const archived =
    client.status === 'archived'

  return (
    <div
      className="flex items-center justify-end gap-0.5"
      onClick={(event) => event.stopPropagation()}
    >
      {onView && (
        <IconButton
          icon={Eye}
          label="View client"
          disabled={disabled}
          onClick={() => onView(client)}
        />
      )}

      {!archived && onEdit && (
        <IconButton
          icon={Pencil}
          label="Edit client"
          disabled={disabled}
          onClick={() => onEdit(client)}
        />
      )}

      {!archived && onArchive && (
        <IconButton
          icon={Archive}
          label="Archive client"
          disabled={disabled}
          onClick={() => onArchive(client)}
        />
      )}

      {archived && onRestore && (
        <IconButton
          icon={ArchiveRestore}
          label="Restore client"
          disabled={disabled}
          onClick={() => onRestore(client)}
        />
      )}
    </div>
  )
}
