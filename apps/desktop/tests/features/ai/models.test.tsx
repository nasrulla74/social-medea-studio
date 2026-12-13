import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent } from '@testing-library/react'
import { expect, it, vi, afterEach } from 'vitest'
import { AiPage } from '@/features/ai/AiPage'
import { setActiveWorkspaceId } from '@/features/auth/context/active-workspace'

vi.mock('@/features/auth/context/auth-context', () => ({
  useAuth: () => ({ workspace: { id: 'demo', role: 'owner' } }),
}))
afterEach(() => {
  vi.unstubAllGlobals()
  setActiveWorkspaceId(null)
})
it('loads saved models without exposing a key and saves the selected model ID', async () => {
  setActiveWorkspaceId('demo')
  const row = { id: 'key', name: 'OpenAI', active: true, provider: 'openai', model: 'OLD' }
  const request = vi.fn(async ({ path }: { path: string; body?: unknown }) => ({
    status: 200,
    body: {
      success: true,
      data: path.endsWith('/models') ? ['vision', 'text'] : path === '/ai-connections' ? [row] : [],
    },
  }))
  vi.stubGlobal('desktopBusiness', { request })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AiPage />
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByLabelText('Edit'))
  const picker = await screen.findByLabelText('Available models')
  expect(request.mock.calls.find(([r]) => r.path.endsWith('/models'))?.[0].body).toEqual({ id: 'key' })
  fireEvent.change(picker, { target: { value: 'vision' } })
  expect(screen.getByLabelText('Model ID')).toHaveValue('vision')
  fireEvent.click(screen.getByText('Save'))
  await screen.findByText('Saved successfully.')
  expect(request.mock.calls.find(([r]) => r.path.endsWith('/key'))?.[0].body).toMatchObject({
    model: 'vision',
  })
})
