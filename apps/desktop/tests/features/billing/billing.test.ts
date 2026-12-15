import { expect, it } from 'vitest'
import { status, summary } from '@/features/billing/model'
const invoice = {
  id: 'a',
  reference: 'INV-A',
  customer: 'A',
  clientId: '1',
  issued: '2024-01-01',
  due: '2024-01-15',
  amount: 1000,
  paid: 300,
  payments: [],
  currency: 'MVR',
  label: 'Social',
}
it('flags overdue balances starting the day after due date', () => {
  expect(status(invoice, invoice.due)).toBe('Partial')
  expect(status(invoice, '2024-01-16')).toBe('Overdue')
  expect(status({ ...invoice, paid: 1000 }, '2024-01-16')).toBe('Paid')
})
it('keeps campaign costs and invoices in their own currency', () => {
  expect(
    summary({
      today: '2024-01-16',
      clients: [],
      subscriptions: [],
      runs: [],
      invoices: [invoice],
      costs: [{ clientId: '1', name: 'A', currency: 'USD', amount: 200 }],
    }),
  ).toEqual([
    { name: 'A', amount: 1000, paid: 300, currency: 'MVR', cost: 0 },
    { name: 'A', amount: 0, paid: 0, currency: 'USD', cost: 200 },
  ])
})
