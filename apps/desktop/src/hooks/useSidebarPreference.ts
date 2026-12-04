import { useCallback } from 'react'

import { useLocalStorage } from '@/hooks/useLocalStorage'

export const SIDEBAR_STORAGE_KEY =
  'social-medea-sidebar-collapsed'

export const DEFAULT_SIDEBAR_COLLAPSED = true

export function normalizeSidebarPreference(
  value: unknown
): boolean {
  return typeof value === 'boolean'
    ? value
    : DEFAULT_SIDEBAR_COLLAPSED
}

export function useSidebarPreference() {
  const [storedValue, setStoredValue] =
    useLocalStorage<unknown>(
      SIDEBAR_STORAGE_KEY,
      DEFAULT_SIDEBAR_COLLAPSED
    )

  const collapsed =
    normalizeSidebarPreference(storedValue)

  const setCollapsed = useCallback(
    (value: boolean) => {
      setStoredValue(value)
    },
    [setStoredValue]
  )

  const toggleCollapsed = useCallback(() => {
    setStoredValue((previous: unknown) =>
      !normalizeSidebarPreference(previous)
    )
  }, [setStoredValue])

  return {
    collapsed,
    setCollapsed,
    toggleCollapsed,
  }
}
