import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { it, expect, vi } from 'vitest'
import { CampaignForm } from '@/features/campaigns/CampaignForm'
import { cents, money } from '@/features/campaigns/money'
import { request } from '@/features/ai/request'
vi.mock('@/features/ai/request', () => ({ request: vi.fn(async () => ({ id: 'created' })) }))
it('uses exact minor units and rejects ambiguous spend amounts', () => {
  expect(cents('19.9')).toBe(1990)
  expect(money(cents('0.29'), 'MVR')).toBe('MVR 0.29')
  for (const invalid of ['', '-1.00', '2.999', '1e3', '10,000', '20000000.01'])
    expect(() => cents(invalid)).toThrow()
})
it('requires a valid date range then saves a scoped multi-platform campaign', async () => {
  const saved = vi.fn()
  render(
    <CampaignForm
      workspace="ws"
      brands={[{ id: 'brand', label: 'Client · Harbour' }]}
      duplicate={false}
      cancel={vi.fn()}
      saved={saved}
    />,
  )
  const enter = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  enter('Client and brand', 'brand')
  enter('Campaign name', 'Trip')
  enter('Objective', 'Acquire leads')
  enter('Start date', '2027-05-01')
  enter('End date', '2027-04-30')
  enter('Budget', '2500.05')
  fireEvent.click(screen.getByLabelText('Facebook'))
  fireEvent.click(screen.getByText('Save campaign'))
  expect(await screen.findByRole('alert')).toHaveTextContent('End date')
  expect(request).not.toHaveBeenCalled()
  enter('End date', '2027-05-31')
  fireEvent.click(screen.getByText('Save campaign'))
  await waitFor(() => expect(saved).toHaveBeenCalledWith('created'))
  expect(request).toHaveBeenCalledWith(
    'ws',
    'POST',
    '/campaigns/save',
    expect.objectContaining({
      brandId: 'brand',
      platforms: ['Instagram', 'Facebook'],
      budget: 250005,
      currency: 'MVR',
    }),
  )
})
