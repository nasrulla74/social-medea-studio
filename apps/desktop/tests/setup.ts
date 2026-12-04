import '@testing-library/jest-dom/vitest'

import { cleanup } from '@testing-library/react'

import {
  afterEach,
  beforeEach,
  vi,
} from 'vitest'

import {
  onlineManager,
  focusManager,
} from '@tanstack/react-query'

beforeEach(() => {
  onlineManager.setOnline(true)
  focusManager.setFocused(true)

  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  cleanup()

  vi.useRealTimers()
  vi.restoreAllMocks()

  onlineManager.setOnline(true)
  focusManager.setFocused(undefined)

  localStorage.clear()
  sessionStorage.clear()
})
