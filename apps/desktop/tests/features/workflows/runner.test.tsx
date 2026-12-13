import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { expect, it, vi, afterEach } from 'vitest'
import { readSource } from '@/features/workflows/source'
import { Runner } from '@/features/workflows/Runner'
import { setActiveWorkspaceId } from '@/features/auth/context/active-workspace'
import type { Workflow } from '@social-medea/shared-types'

afterEach(() => {
  vi.unstubAllGlobals()
  setActiveWorkspaceId(null)
})
const workflow: Workflow = {
  id: 'w',
  revision: 2,
  archived: false,
  config: {
    name: 'Rent',
    connectionId: 'p',
    category: 'Business',
    company: 2,
    kind: 'in_invoice',
    journal: 4,
    account: 5,
    partner: 8,
    paymentJournal: 1,
    method: 9,
    aiId: 'ai',
    prompt: '',
    attach: true,
  },
  partnerName: 'Bob',
  accountName: 'Rent expense',
  companyName: 'Test',
  journalName: 'Bills',
}
function setup() {
  setActiveWorkspaceId('demo')
  const submit = vi.fn(async ({ body }: { body: Record<string, unknown> }) => {
    const data = {
      catalogue: {
        currency: { id: 1, name: 'MVR' },
        journals: [{ id: 1, name: 'Bank', inbound: [], outbound: [{ id: 9, name: 'Manual' }] }],
      },
      partners: [{ id: 8, name: 'Bob' }],
      extract: {
        partner: 'Bob',
        total: '10',
        currency: 'MVR',
        date: '2026-01-01',
        paymentDate: '2026-01-02',
        paymentAmount: '10',
        description: 'Rent',
        reference: 'RENT',
        due: '',
      },
      post: { message: 'paid', moveId: 77 },
    }[String(body.op)]
    return { status: 201, body: { success: true, data } }
  })
  vi.stubGlobal('desktopBusiness', { request: submit })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Runner
        workspace="demo"
        workflow={workflow}
        inventory={{
          workflows: [workflow],
          profiles: [
            {
              id: 'p',
              name: 'Odoo',
              origin: 'https://example.org',
              database: 'erp',
              login: 'user',
              revision: 1,
              mappings: [],
            },
          ],
          providers: [{ id: 'ai', provider: 'openai', name: 'Vision', model: 'model' }],
        }}
        setBusy={() => {}}
      />
    </QueryClientProvider>,
  )
  return submit
}
it('pastes both sources and posts only the selected attachment after review', async () => {
  const submit = setup()
  await screen.findByText(/Register payment .*Bank/)
  function paste(name: string) {
    fireEvent.paste(window, {
      clipboardData: { files: [new File(['receipt'], name, { type: 'image/png' })] },
    })
  }
  paste('source.png')
  fireEvent.click(await screen.findByLabelText(/Attach bill/))
  fireEvent.click(screen.getByRole('button', { name: 'Payment slip' }))
  paste('slip.png')
  await screen.findByLabelText(/Attach slip/)
  fireEvent.click(screen.getByRole('button', { name: /Extract details/ }))
  await screen.findByDisplayValue('RENT')
  expect(submit.mock.calls.find(([r]) => r.body.op === 'extract')?.[0].body).toMatchObject({
    bill: { name: 'source.png' },
    slip: { name: 'slip.png' },
  })
  expect(submit.mock.calls.some(([r]) => r.body.op === 'post')).toBe(false)
  const button = screen.getByRole('button', { name: /Post with payment/ })
  expect(button).toBeDisabled()
  await waitFor(() => expect(screen.getByLabelText('Confirm Odoo partner')).toHaveTextContent('Bob'))
  fireEvent.change(screen.getByLabelText('Confirm Odoo partner'), { target: { value: '8' } })
  fireEvent.click(button)
  await screen.findByText(/Posted #77/)
  expect(submit.mock.calls.filter(([r]) => r.body.op === 'post').map(([r]) => r.body)).toMatchObject([
    {
      files: [{ name: 'slip.png' }],
      partner: 8,
      total: 10,
      payment: { date: '2026-01-02', amount: 10 },
    },
  ])
})
it('rejects unsupported clipboard file types', () => {
  expect(() => readSource(new File(['x'], 'other.svg', { type: 'image/svg+xml' }))).toThrow('PNG')
})
