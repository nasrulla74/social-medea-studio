import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { expect, it, vi, afterEach } from 'vitest'
import { BrandStudio } from '@/features/clients/pages/BrandStudio'
import { clientService } from '@/features/clients/services'

vi.mock('@/features/auth/context/auth-context', () => ({
  useAuth: () => ({ workspace: { id: 'test', role: 'owner' } }),
}))
afterEach(() => {
  vi.restoreAllMocks()
})

it('creates a client brand with audience and content preferences across tabs', async () => {
  const save = vi.spyOn(clientService, 'saveBrand')
  const clients = await clientService.brandDirectory()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BrandStudio />
    </QueryClientProvider>,
  )
  const create = screen.getByRole('button', { name: 'New brand' })
  await waitFor(() => expect(create).toBeEnabled())
  fireEvent.change(screen.getByLabelText('Filter by client'), { target: { value: clients[0].id } })
  fireEvent.click(create)
  fireEvent.change(await screen.findByLabelText(/Brand name/), { target: { value: 'Harbour test' } })
  fireEvent.click(screen.getByText('Audiences'))
  fireEvent.click(screen.getByText('Add audience'))
  fireEvent.change(screen.getByLabelText('Audience name'), { target: { value: 'Travellers' } })
  fireEvent.change(screen.getByLabelText('Interests'), { target: { value: 'Fishing, Diving' } })
  fireEvent.click(screen.getByText('Content guidelines'))
  fireEvent.change(screen.getByLabelText('Keywords'), { target: { value: 'Sea, Sand' } })
  fireEvent.click(screen.getByText('Create brand'))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      clients[0].id,
      expect.objectContaining({
        keywords: ['Sea', 'Sand'],
        audiences: [expect.objectContaining({ name: 'Travellers', interests: ['Fishing', 'Diving'] })],
      }),
      undefined,
    ),
  )
  await screen.findByText('Harbour test saved.', {}, { timeout: 5000 })
}, 15000)
