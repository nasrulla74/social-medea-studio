import { describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'

import {
  DEFAULT_SIDEBAR_COLLAPSED,
  SIDEBAR_STORAGE_KEY,
  normalizeSidebarPreference,
  useSidebarPreference,
} from '@/hooks/useSidebarPreference'

describe('normalizeSidebarPreference', () => {
  it('preserves true', () => {
    expect(normalizeSidebarPreference(true)).toBe(true)
  })

  it('preserves false', () => {
    expect(normalizeSidebarPreference(false)).toBe(false)
  })

  it.each([
    undefined,
    null,
    'true',
    'false',
    '',
    0,
    1,
    {},
    [],
    ['false'],
  ])('normalizes invalid value %j', (value) => {
    expect(normalizeSidebarPreference(value))
      .toBe(DEFAULT_SIDEBAR_COLLAPSED)
  })
})

describe('useSidebarPreference', () => {
  it('defaults to collapsed', () => {
    const { result } = renderHook(useSidebarPreference)

    expect(result.current.collapsed).toBe(true)
  })

  it('loads a saved expanded preference', () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, 'false')

    const { result } = renderHook(useSidebarPreference)

    expect(result.current.collapsed).toBe(false)
  })

  it('loads a saved collapsed preference', () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, 'true')

    const { result } = renderHook(useSidebarPreference)

    expect(result.current.collapsed).toBe(true)
  })

  it('toggles and persists the preference', () => {
    const { result } = renderHook(useSidebarPreference)

    act(() => result.current.toggleCollapsed())

    expect(result.current.collapsed).toBe(false)
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY))
      .toBe('false')

    act(() => result.current.toggleCollapsed())

    expect(result.current.collapsed).toBe(true)
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY))
      .toBe('true')
  })

  it('supports explicitly setting the preference', () => {
    const { result } = renderHook(useSidebarPreference)

    act(() => result.current.setCollapsed(false))

    expect(result.current.collapsed).toBe(false)
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY))
      .toBe('false')
  })

  it('retains the preference after remounting', () => {
    const first = renderHook(useSidebarPreference)

    act(() => first.result.current.setCollapsed(false))

    first.unmount()

    const second = renderHook(useSidebarPreference)

    expect(second.result.current.collapsed).toBe(false)
  })

  it('recovers from malformed JSON', () => {
    localStorage.setItem(
      SIDEBAR_STORAGE_KEY,
      'invalid-json'
    )

    const { result } = renderHook(useSidebarPreference)

    expect(result.current.collapsed).toBe(true)
  })

  it('recovers from an invalid stored type', () => {
    localStorage.setItem(
      SIDEBAR_STORAGE_KEY,
      JSON.stringify('false')
    )

    const { result } = renderHook(useSidebarPreference)

    expect(result.current.collapsed).toBe(true)

    act(() => result.current.toggleCollapsed())

    expect(result.current.collapsed).toBe(false)
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY))
      .toBe('false')
  })
})
