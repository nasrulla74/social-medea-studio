import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { LoginPage } from '@/features/auth/components/LoginPage'

it('shows Appeul Nexus on sign-in, recovery and invitation screens', () => {
  const onLogin = vi.fn()
  const { container } = render(<LoginPage onLogin={onLogin} />)

  expect(screen.getByRole('heading', { level: 1, name: 'Appeul Nexus' })).toBeVisible()
  expect(container.querySelector('img[alt=""]')).toHaveAttribute('src', './appeul-nexus.svg')
  expect(screen.getByText('Sign in to your workspace')).toBeVisible()

  fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Appeul Nexus' })).toBeVisible()
  expect(screen.getByText('Reset your password')).toBeVisible()

  fireEvent.click(screen.getByRole('button', { name: 'Accept invitation' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Appeul Nexus' })).toBeVisible()
  expect(screen.getByText('Accept an invitation')).toBeVisible()
  expect(onLogin).not.toHaveBeenCalled()
})
