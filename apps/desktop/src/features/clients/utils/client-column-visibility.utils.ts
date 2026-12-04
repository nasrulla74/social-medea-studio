import {
  CLIENT_HIDEABLE_COLUMNS,
} from '../constants/client-columns.config'

export type ClientColumnVisibility =
  Record<string, boolean>

export function createDefaultColumnVisibility():
  ClientColumnVisibility {
  return {}
}

export function sanitizeColumnVisibility(
  value: unknown
): ClientColumnVisibility {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    return createDefaultColumnVisibility()
  }

  const stored = value as Record<string, unknown>

  const visibility: ClientColumnVisibility = {}

  for (const column of CLIENT_HIDEABLE_COLUMNS) {
    if (
      Object.prototype.hasOwnProperty.call(stored, column.id) &&
      stored[column.id] === false
    ) {
      visibility[column.id] = false
    }
  }

  return visibility
}

export function isClientColumnVisible(
  visibility: ClientColumnVisibility,
  columnId: string
): boolean {
  return visibility[columnId] !== false
}
