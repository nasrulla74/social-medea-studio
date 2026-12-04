import {
  describe,
  expect,
  it,
} from 'vitest'

import {
  isLeftPinnedColumn,
  isRightPinnedColumn,
  isPinnedColumn,
  getClientColumnPinningStyle,
} from '@/features/clients/utils/client-column-pinning.utils'

import {
  CLIENT_COLUMN_CONFIG,
  CLIENT_COLUMN_WIDTHS,
  CLIENT_HIDEABLE_COLUMNS,
} from '@/features/clients/constants/client-columns.config'

describe('Client column pinning', () => {
  describe('Left-pinned columns', () => {
    it('pins the selection column', () => {
      expect(isLeftPinnedColumn('selection')).toBe(true)
    })

    it('pins the client identity column', () => {
      expect(isLeftPinnedColumn('name')).toBe(true)
    })

    it('does not pin other columns to the left', () => {
      for (const column of CLIENT_COLUMN_CONFIG) {
        if (
          column.id !== 'selection' &&
          column.id !== 'name'
        ) {
          expect(
            isLeftPinnedColumn(column.id)
          ).toBe(false)
        }
      }
    })
  })

  describe('Right-pinned columns', () => {
    it('pins the actions column', () => {
      expect(isRightPinnedColumn('actions')).toBe(true)
    })

    it('does not pin other columns to the right', () => {
      for (const column of CLIENT_COLUMN_CONFIG) {
        if (column.id !== 'actions') {
          expect(
            isRightPinnedColumn(column.id)
          ).toBe(false)
        }
      }
    })

    it('rejects unknown columns', () => {
      expect(isRightPinnedColumn('unknown')).toBe(false)
    })
  })

  describe('Combined column pinning', () => {
    it('recognizes all mandatory pinned columns', () => {
      for (const id of ['selection', 'name', 'actions']) {
        expect(isPinnedColumn(id)).toBe(true)
      }
    })

    it('does not pin optional columns', () => {
      for (const column of CLIENT_HIDEABLE_COLUMNS) {
        expect(isPinnedColumn(column.id)).toBe(false)
      }
    })

    it('does not pin unknown columns', () => {
      expect(isPinnedColumn('unknown')).toBe(false)
    })
  })

  describe('Sticky positioning', () => {
    it('positions selection at the left edge', () => {
      expect(
        getClientColumnPinningStyle('selection')
      ).toEqual({
        position: 'sticky',
        left: 0,
      })
    })

    it('positions client identity after selection', () => {
      expect(
        getClientColumnPinningStyle('name')
      ).toEqual({
        position: 'sticky',
        left: CLIENT_COLUMN_WIDTHS.selection,
      })
    })

    it('positions actions at the right edge', () => {
      expect(
        getClientColumnPinningStyle('actions')
      ).toEqual({
        position: 'sticky',
        right: 0,
      })
    })

    it('does not apply sticky styles to other columns', () => {
      for (const column of CLIENT_HIDEABLE_COLUMNS) {
        expect(
          getClientColumnPinningStyle(column.id)
        ).toBeUndefined()
      }

      expect(
        getClientColumnPinningStyle('unknown')
      ).toBeUndefined()
    })
  })

  describe('Column configuration compatibility', () => {
    it('prevents pinned columns from being hidden', () => {
      for (const column of CLIENT_COLUMN_CONFIG) {
        if (isPinnedColumn(column.id)) {
          expect(column.canHide).toBe(false)
        }
      }
    })

    it('allows all unpinned columns to be hidden', () => {
      for (const column of CLIENT_COLUMN_CONFIG) {
        if (!isPinnedColumn(column.id)) {
          expect(column.canHide).toBe(true)
        }
      }
    })

    it('maintains a valid width configuration', () => {
      expect(CLIENT_COLUMN_WIDTHS.selection).toBe(40)
      expect(CLIENT_COLUMN_WIDTHS.name).toBe(240)
      expect(CLIENT_COLUMN_WIDTHS.actions).toBe(128)

      const totalWidth = CLIENT_COLUMN_CONFIG.reduce(
        (total, column) => total + column.width,
        0
      )

      expect(totalWidth).toBe(1018)
    })
  })
})
