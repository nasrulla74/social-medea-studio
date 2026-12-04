import {
  describe,
  expect,
  it,
} from 'vitest'

import {
  act,
} from '@testing-library/react'

import {
  onlineManager,
} from '@tanstack/react-query'

import {
  useOnlineStatus,
} from '@/hooks/useOnlineStatus'

import {
  renderHookWithProviders,
} from '../helpers'

describe('useOnlineStatus', () => {
  it('reports the initial online state', () => {
    const { result } = renderHookWithProviders(
      () => useOnlineStatus()
    )

    expect(result.current).toBe(true)
  })

  it('reports the initial offline state', () => {
    onlineManager.setOnline(false)

    const { result } = renderHookWithProviders(
      () => useOnlineStatus()
    )

    expect(result.current).toBe(false)
  })

  it('responds to network disconnection', () => {
    const { result } = renderHookWithProviders(
      () => useOnlineStatus()
    )

    act(() => {
      onlineManager.setOnline(false)
    })

    expect(result.current).toBe(false)
  })

  it('responds to network reconnection', () => {
    onlineManager.setOnline(false)

    const { result } = renderHookWithProviders(
      () => useOnlineStatus()
    )

    act(() => {
      onlineManager.setOnline(true)
    })

    expect(result.current).toBe(true)
  })

  it('synchronizes multiple hook subscribers', () => {
    const first = renderHookWithProviders(
      () => useOnlineStatus()
    )

    const second = renderHookWithProviders(
      () => useOnlineStatus()
    )

    act(() => {
      onlineManager.setOnline(false)
    })

    expect(first.result.current).toBe(false)
    expect(second.result.current).toBe(false)

    act(() => {
      onlineManager.setOnline(true)
    })

    expect(first.result.current).toBe(true)
    expect(second.result.current).toBe(true)
  })

  it('handles repeated network transitions', () => {
    const { result } = renderHookWithProviders(
      () => useOnlineStatus()
    )

    for (const state of [
      false,
      true,
      false,
      true,
    ]) {
      act(() => {
        onlineManager.setOnline(state)
      })

      expect(result.current).toBe(state)
    }
  })
})
