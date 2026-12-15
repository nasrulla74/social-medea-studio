import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { Billing } from '@/features/billing/Billing'
import { request } from '@/features/ai/request'
vi.mock('@/features/auth/context/auth-context', () => ({
  useAuth: () => ({ workspace: { role: 'owner', id: 'demo' } }),
}))
vi.mock('@/features/workflows/api', () => ({
  field: '',
  stack: '',
  useDirectory: () => ({}),
  failure: String,
}))
vi.mock('@/features/ai/request', () => ({
  request: vi.fn(async () => ({
    today: '2025-01-01',
    clients: [{ name: 'Acme', id: 'client', currencyCode: 'USD' }],
    invoices: [],
    runs: [],
    costs: [],
    subscriptions: [],
  })),
}))
it('issues a one-time charge in minor units with client currency and default terms', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Billing />
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByText('New invoice'))
  for (const [label, value] of [
    ['Client', 'client'],
    ['Reference after INV-', 'a1'],
    ['Service or extra charge', 'Photo'],
    ['Amount', '19.95'],
  ] as const) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
  fireEvent.click(screen.getByText('Issue invoice'))
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith('demo', 'POST', '/billing', {
      op: 'charge',
      clientId: 'client',
      amount: 1995,
      reference: 'A1',
      label: 'Photo',
      currency: 'USD',
      issued: '2025-01-01',
      due: '2025-01-15',
    }),
  )
})
