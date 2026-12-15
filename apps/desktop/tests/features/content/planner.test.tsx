import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { dates, step } from '@/features/content/calendar'
import { Planner } from '@/features/content/Planner'
import { request } from '@/features/ai/request'
vi.mock('@/features/ai/request', () => ({
  request: vi.fn(
    async (_workspace: string, _method: string, path: string, params: { first: string }) => {
      if (path === '/calendar/range')
        return [
          {
            id: 'p',
            postId: 'p',
            day: params.first,
            caption: 'Reef trip',
            platform: 'Instagram',
            brandId: 'b',
            status: 'draft',
            startsAt: null,
          },
        ]
      if (path === '/calendar/post')
        return {
          id: 'p',
          revision: 3,
          platform: 'Instagram',
          caption: 'Reef trip',
          hashtags: '#ocean',
          brandId: 'b',
          status: 'draft',
        }
      return { count: 4 }
    },
  ),
}))
it('handles Monday weeks and month boundaries', () => {
  expect(dates('2027-01-01', 'Week')).toEqual([
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
  ])
  expect(dates('2028-02-01', 'Month')).toContain('2028-02-29')
  expect(step('2028-01-31', 'Month', 1)).toBe('2028-02-01')
  expect(dates('2028-01-31', 'Day')).toHaveLength(1)
  expect(dates('2028-01-31', 'Queue')).toHaveLength(31)
})
it('sends a single revision-checked request for a multi-platform repeating post', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Planner
        workspace="w"
        brands={[{ id: 'b', label: 'Brand' }]}
        admin
        locked={false}
        opened={null}
        select={vi.fn()}
      />
    </QueryClientProvider>,
  )
  fireEvent.change(screen.getByLabelText('Calendar timezone'), { target: { value: 'UTC' } })
  fireEvent.click(await screen.findByText(/Brand · Reef trip/))
  fireEvent.change(await screen.findByLabelText('Date'), { target: { value: '2040-10-01' } })
  fireEvent.click(screen.getByLabelText('Facebook'))
  fireEvent.change(screen.getByLabelText('Repeat'), { target: { value: 'weekly' } })
  fireEvent.click(screen.getByText('Schedule 4'))
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      'w',
      'POST',
      '/calendar/schedule',
      expect.objectContaining({
        id: 'p',
        revision: 3,
        platforms: ['Instagram', 'Facebook'],
        day: '2040-10-01',
        zone: 'UTC',
        repeat: 'weekly',
        count: 2,
      }),
    ),
  )
  expect(await screen.findByText(/4 scheduled/)).toBeInTheDocument()
})
