import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { it, expect, vi } from 'vitest'
import type { Brand } from '@social-medea/shared-types'
import { Knowledge } from '@/features/clients/components/brands/Knowledge'
import { request } from '@/features/ai/request'

vi.mock('@/features/ai/request', () => ({ request: vi.fn() }))
it('saves FAQs and text references without opting documents into AI', async () => {
  const close = vi.fn()
  vi.mocked(request)
    .mockResolvedValueOnce({
      updatedAt: 'revision',
      knowledge: {
        business: '',
        documents: [],
        offerings: [],
        faqs: [],
        pillars: [],
        instructions: '',
        approved: [],
        prohibited: [],
      },
    })
    .mockResolvedValueOnce({})
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Knowledge
        brand={{ id: 'b', clientId: 'c', name: 'Harbour' } as Brand}
        workspace="test"
        writable
        close={close}
      />
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByText('FAQs'))
  fireEvent.click(screen.getByText('Add FAQ'))
  fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'Where?' } })
  fireEvent.change(screen.getByLabelText('Answer'), { target: { value: 'Malé' } })
  fireEvent.click(screen.getByText('Documents'))
  fireEvent.click(screen.getByText('Add document'))
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Guide' } })
  fireEvent.change(screen.getByLabelText('Document text'), { target: { value: 'Notes' } })
  expect(screen.getByLabelText('Allow AI analysis')).not.toBeChecked()
  fireEvent.click(screen.getByText('Save knowledge'))
  await waitFor(() => expect(close).toHaveBeenCalledWith(true))
  expect(request).toHaveBeenLastCalledWith(
    'test',
    'POST',
    '/brand-studio/knowledge/save',
    expect.objectContaining({
      brandId: 'b',
      updatedAt: 'revision',
      knowledge: expect.objectContaining({
        documents: [{ title: 'Guide', text: 'Notes', allowAI: false }],
        faqs: [{ question: 'Where?', answer: 'Malé' }],
      }),
    }),
  )
}, 15000)
