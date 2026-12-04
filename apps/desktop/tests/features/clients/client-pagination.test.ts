import {
  describe,
  expect,
  it,
} from 'vitest'

import type {
  PaginationMeta,
} from '@social-medea/shared-types'

import {
  CLIENT_PAGE_SIZES,
  getClientPaginationState,
} from '@/features/clients/utils/client-pagination.utils'

function createMeta(
  overrides: Partial<PaginationMeta> = {}
): PaginationMeta {
  return {
    page: 1,
    pageSize: 10,
    totalItems: 27,
    totalPages: 3,
    hasNextPage: true,
    hasPreviousPage: false,
    ...overrides,
  }
}

describe('Client pagination utility', () => {
  it('provides the supported page sizes', () => {
    expect(CLIENT_PAGE_SIZES).toEqual([
      10, 25, 50, 100,
    ])
  })

  it('calculates the first page range', () => {
    const state = getClientPaginationState(
      createMeta()
    )

    expect(state.firstItem).toBe(1)
    expect(state.lastItem).toBe(10)
  })

  it('calculates the middle page range', () => {
    const state = getClientPaginationState(
      createMeta({
        page: 2,
        hasPreviousPage: true,
      })
    )

    expect(state.firstItem).toBe(11)
    expect(state.lastItem).toBe(20)
  })

  it('calculates a partial last page', () => {
    const state = getClientPaginationState(
      createMeta({
        page: 3,
        hasPreviousPage: true,
        hasNextPage: false,
      })
    )

    expect(state.firstItem).toBe(21)
    expect(state.lastItem).toBe(27)
  })

  it('handles empty results', () => {
    const state = getClientPaginationState(
      createMeta({
        totalItems: 0,
        totalPages: 0,
        hasNextPage: false,
      })
    )

    expect(state.firstItem).toBe(0)
    expect(state.lastItem).toBe(0)
    expect(state.currentPage).toBe(1)
    expect(state.pageCount).toBe(1)
    expect(state.canGoPrevious).toBe(false)
    expect(state.canGoNext).toBe(false)
  })

  it('handles a single record', () => {
    const state = getClientPaginationState(
      createMeta({
        totalItems: 1,
        totalPages: 1,
        hasNextPage: false,
      })
    )

    expect(state.firstItem).toBe(1)
    expect(state.lastItem).toBe(1)
    expect(state.pageCount).toBe(1)
  })

  it('disables backward navigation on the first page', () => {
    const state = getClientPaginationState(
      createMeta()
    )

    expect(state.canGoPrevious).toBe(false)
    expect(state.canGoNext).toBe(true)
    expect(state.previousPage).toBe(1)
    expect(state.nextPage).toBe(2)
  })

  it('enables navigation in both directions on a middle page', () => {
    const state = getClientPaginationState(
      createMeta({
        page: 2,
        hasPreviousPage: true,
      })
    )

    expect(state.canGoPrevious).toBe(true)
    expect(state.canGoNext).toBe(true)
    expect(state.previousPage).toBe(1)
    expect(state.nextPage).toBe(3)
  })

  it('disables forward navigation on the last page', () => {
    const state = getClientPaginationState(
      createMeta({
        page: 3,
        hasPreviousPage: true,
        hasNextPage: false,
      })
    )

    expect(state.canGoPrevious).toBe(true)
    expect(state.canGoNext).toBe(false)
    expect(state.nextPage).toBe(3)
  })

  it('allows recovery from a page beyond the last page', () => {
    const state = getClientPaginationState(
      createMeta({
        page: 4,
        hasPreviousPage: false,
        hasNextPage: false,
      })
    )

    expect(state.currentPage).toBe(3)
    expect(state.firstItem).toBe(0)
    expect(state.lastItem).toBe(0)
    expect(state.canGoPrevious).toBe(true)
    expect(state.canGoNext).toBe(false)
    expect(state.previousPage).toBe(3)
  })

  it('handles a page below the minimum page number', () => {
    const state = getClientPaginationState(
      createMeta({
        page: 0,
      })
    )

    expect(state.currentPage).toBe(1)
    expect(state.firstItem).toBe(0)
    expect(state.lastItem).toBe(0)
    expect(state.canGoPrevious).toBe(false)
  })
})
