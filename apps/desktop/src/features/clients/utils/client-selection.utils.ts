import type {
  ClientDirectoryItem,
} from '@social-medea/shared-types'

export type ClientRowSelection = Record<string, true>

export function reconcileClientSelection(
  selection: ClientRowSelection,
  clients: readonly Pick<ClientDirectoryItem, 'id'>[],
): ClientRowSelection {
  const availableIds = new Set(
    clients.map((client) => client.id)
  )

  const selectedIds = Object.keys(selection)

  const validIds = selectedIds.filter(
    (id) => availableIds.has(id)
  )

  if (validIds.length === selectedIds.length) {
    return selection
  }

  return Object.fromEntries(
    validIds.map((id) => [id, true as const])
  )
}
