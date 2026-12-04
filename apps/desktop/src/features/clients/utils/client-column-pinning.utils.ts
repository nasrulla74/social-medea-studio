import type { CSSProperties } from 'react'

import {
  CLIENT_COLUMN_WIDTHS,
} from '../constants/client-columns.config'

export function isLeftPinnedColumn(
  columnId: string
): boolean {
  return (
    columnId === 'selection' ||
    columnId === 'name'
  )
}

export function isRightPinnedColumn(
  columnId: string
): boolean {
  return columnId === 'actions'
}

export function isPinnedColumn(
  columnId: string
): boolean {
  return (
    isLeftPinnedColumn(columnId) ||
    isRightPinnedColumn(columnId)
  )
}

export function getClientColumnPinningStyle(
  columnId: string
): CSSProperties | undefined {
  if (columnId === 'selection') {
    return {
      position: 'sticky',
      left: 0,
    }
  }

  if (columnId === 'name') {
    return {
      position: 'sticky',
      left: CLIENT_COLUMN_WIDTHS.selection,
    }
  }

  if (columnId === 'actions') {
    return {
      position: 'sticky',
      right: 0,
    }
  }

  return undefined
}
