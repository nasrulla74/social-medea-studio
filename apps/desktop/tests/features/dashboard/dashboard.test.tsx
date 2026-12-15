import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { DashboardPage } from '@/pages/DashboardPage'
import { request } from '@/features/ai/request'
import { localMinute, shiftDay } from '@social-medea/shared-types'
vi.mock('@/features/auth/context/auth-context', () => ({
  useAuth: () => ({ workspace: { id: 'demo', role: 'owner', timezone: 'Indian/Maldives' } }),
}))
vi.mock('@/features/ai/request', () => ({
  request: vi.fn(async () => ({
    today: '2026-12-15',
    clients: 42,
    pending: 2,
    scheduled: 5,
    published: 3,
    failed: 0,
    alerts: [],
    slots: [],
    campaigns: [],
    activity: [],
    business: {
      balances: [{ currency: 'MVR', issued: 1234, open: 500, paid: 734 }],
      subscriptions: 9,
      renewals: [],
      usage: [{ name: 'Text', count: 3 }],
    },
  })),
}))
it('shows workspace results, estimates cost only with a rate, filters dates and navigates', async () => {
  const navigate = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DashboardPage navigate={navigate} />
    </QueryClientProvider>,
  )
  await screen.findByText('42')
  expect(screen.getByText('MVR 12.34')).toBeTruthy()
  expect(screen.queryByText(/≈/)).toBeNull()
  fireEvent.change(screen.getByLabelText('USD per request Text'), { target: { value: '0.05' } })
  expect(screen.getByText('≈ $0.1500')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Report period'), { target: { value: '7' } })
  const end = localMinute(new Date(), 'Indian/Maldives').slice(0, 10)
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith('demo', 'POST', '/dashboard', {
      start: shiftDay(end, -6),
      end,
    }),
  )
  fireEvent.click(await screen.findByText('Billing'))
  expect(navigate).toHaveBeenCalledWith('billing')
})
