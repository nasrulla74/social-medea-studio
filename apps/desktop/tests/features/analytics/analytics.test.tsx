import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { it, expect, vi } from 'vitest'
import { MetricForm } from '@/features/analytics/MetricForm'
import { csvCell, percent } from '@/features/analytics/report'
import { request } from '@/features/ai/request'
vi.mock('@/features/ai/request', () => ({ request: vi.fn(async () => true) }))
it('quotes spreadsheet cells and keeps unknown values separate from zero', () => {
  expect(csvCell('="link"')).toBe('"\'=""link"""')
  expect(csvCell('  +1')).toBe('"\'  +1"')
  expect(csvCell('A,B')).toBe('"A,B"')
  expect(csvCell(-2)).toBe('-2')
  expect(percent(null)).toBe('—')
  expect(percent(0)).toBe('0.0%')
})
it('records daily engagement and exact campaign revenue', async () => {
  const saved = vi.fn()
  render(
    <MetricForm
      workspace="w"
      options={{
        brands: [{ id: 'b', name: 'Brand', clientId: 'c', client: 'Client', archived: false }],
        campaigns: [{ id: 'x', brandId: 'b', name: 'Offer', currency: 'MVR', archived: false }],
      }}
      brand="b"
      campaign="x"
      day="2027-03-01"
      close={vi.fn()}
      saved={saved}
    />,
  )
  fireEvent.change(screen.getByLabelText('impressions'), { target: { value: '120' } })
  fireEvent.change(screen.getByLabelText(/Attributed revenue/), { target: { value: '501.05' } })
  fireEvent.click(screen.getByText('Save metrics'))
  await waitFor(() => expect(saved).toHaveBeenCalledWith('2027-03-01', 'b', 'x'))
  expect(request).toHaveBeenCalledWith(
    'w',
    'POST',
    '/analytics/save',
    expect.objectContaining({
      impressions: 120,
      brandId: 'b',
      revenue: 50105,
      currency: 'MVR',
      campaignId: 'x',
    }),
  )
})
