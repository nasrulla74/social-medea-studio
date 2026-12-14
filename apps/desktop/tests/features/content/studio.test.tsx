import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { ContentStudio } from '@/features/content/ContentStudio'
import { request } from '@/features/ai/request'
vi.mock('@/features/auth/context/auth-context', () => ({
  useAuth: () => ({ workspace: { id: 'w', role: 'owner' } }),
}))
vi.mock('@/features/clients/services', () => ({
  clientService: {
    brandDirectory: async () => [
      { name: 'Client', id: 'c', brands: [{ id: 'b', name: 'Reef', clientId: 'c', updatedAt: 'now' }] },
    ],
  },
}))
vi.mock('@/features/ai/request', () => ({
  request: vi.fn(async (_w: string, _m: string, path: string, body: object) => {
    if (path === '/ai-connections')
      return [{ id: 'key', active: true, name: 'OpenAI', model: 'demo', provider: 'openai' }]
    if (path === '/content/list') return { items: [], more: false }
    if (path === '/content/generate')
      return [{ caption: 'Explore the reef', hashtags: '#ocean', imagePrompt: 'Coral' }]
    return { ...body, id: 'new', status: 'draft', revision: 1 }
  }),
}))
it('reviews generated copy before saving and keeps knowledge opt-in', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ContentStudio />
    </QueryClientProvider>,
  )
  await screen.findByText('OpenAI · demo')
  fireEvent.change(screen.getByLabelText(/Client and brand/), { target: { value: 'b' } })
  fireEvent.change(screen.getByLabelText(/Creative brief/), { target: { value: 'Reef trip' } })
  fireEvent.click(screen.getByText('Generate variations'))
  const option = await screen.findByText('Use option 1')
  expect(request).toHaveBeenCalledWith(
    'w',
    'POST',
    '/content/generate',
    expect.objectContaining({ brandId: 'b', includeKnowledge: false, connectionId: 'key' }),
  )
  expect(screen.getByLabelText('Caption')).toHaveValue('')
  fireEvent.click(option)
  expect(screen.getByLabelText('Caption')).toHaveValue('Explore the reef')
  fireEvent.click(screen.getByText('Save draft'))
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      'w',
      'POST',
      '/content/save',
      expect.objectContaining({ caption: 'Explore the reef', hashtags: '#ocean', assetId: null }),
    ),
  )
  await screen.findByText('Draft saved.')
  expect(screen.getByText('Submit for review')).toBeDisabled()
})
