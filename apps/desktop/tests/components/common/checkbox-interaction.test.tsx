import { useState } from 'react'

import {
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  screen,
  waitFor,
} from '@testing-library/react'

import {
  Checkbox,
} from '@/components/ui/checkbox'

import {
  renderWithProviders,
} from '../../helpers'

function ControlledCheckbox() {
  const [checked, setChecked] = useState(false)

  return (
    <Checkbox
      checked={checked}
      onCheckedChange={setChecked}
      aria-label="Test selection"
    />
  )
}

describe('Checkbox interaction', () => {
  it('calls onCheckedChange when clicked', async () => {
    const onCheckedChange = vi.fn()

    const { user } = renderWithProviders(
      <Checkbox
        checked={false}
        onCheckedChange={onCheckedChange}
        aria-label="Test selection"
      />
    )

    await user.click(
      screen.getByRole('checkbox', {
        name: 'Test selection',
      })
    )

    expect(onCheckedChange)
      .toHaveBeenCalledTimes(1)

    expect(onCheckedChange.mock.calls[0]?.[0])
      .toBe(true)
  })

  it('updates controlled checkbox state', async () => {
    const { user } = renderWithProviders(
      <ControlledCheckbox />
    )

    await user.click(
      screen.getByRole('checkbox')
    )

    await waitFor(() => {
      expect(
        screen.getByRole('checkbox')
      ).toBeChecked()
    })
  })

  it('supports selecting and unselecting', async () => {
    const { user } = renderWithProviders(
      <ControlledCheckbox />
    )

    await user.click(
      screen.getByRole('checkbox')
    )

    await waitFor(() => {
      expect(
        screen.getByRole('checkbox')
      ).toBeChecked()
    })

    await user.click(
      screen.getByRole('checkbox')
    )

    await waitFor(() => {
      expect(
        screen.getByRole('checkbox')
      ).not.toBeChecked()
    })
  })

  it('supports keyboard selection', async () => {
    const { user } = renderWithProviders(
      <ControlledCheckbox />
    )

    await user.tab()

    expect(
      screen.getByRole('checkbox')
    ).toHaveFocus()

    await user.keyboard(' ')

    await waitFor(() => {
      expect(
        screen.getByRole('checkbox')
      ).toBeChecked()
    })
  })
})
