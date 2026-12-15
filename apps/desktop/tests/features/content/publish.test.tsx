import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Publish } from '@/features/content/SocialConnections'
import { request } from '@/features/ai/request'
import type { ContentPost } from '@social-medea/shared-types'
vi.mock('@/features/ai/request', () => ({
  request: vi.fn(async () => ({
    enabled: true,
    accounts: [{ id: 'a', brandId: 'b', platform: 'Facebook', target: '123', name: 'Test Page' }],
  })),
}))
const post: ContentPost = {
  id: 'p',
  revision: 2,
  day: null,
  asset: null,
  assetId: null,
  caption: 'Hello',
  hashtags: '#hello',
  platform: 'Facebook',
  brandId: 'b',
  status: 'approved',
  brief: '',
  imagePrompt: '',
  feedback: '',
  approvedAt: '2035-01-01',
}
it('requires explicit confirmation and binds the approved revision and linked account', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Publish workspace="w" post={post} />
    </QueryClientProvider>,
  )
  const button = await screen.findByText('Publish now')
  fireEvent.click(button)
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Test Page'))
  expect(request).toHaveBeenCalledTimes(1)
  fireEvent.click(button)
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith('w', 'POST', '/meta/enqueue', {
      accountId: 'a',
      postId: 'p',
      postRevision: 2,
      slot: null,
      confirm: true,
    }),
  )
  confirm.mockRestore()
})
