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
function setup(config = workflow.config) {
  setActiveWorkspaceId('demo')
  const submit = vi.fn(async ({ body }: { body: Record<string, unknown> }) => {
    const data = {
      catalogue: {
        currency: { id: 1, name: 'MVR' },
        journals: [{ id: 1, name: 'Bank', inbound: [], outbound: [{ id: 9, name: 'Manual' }] }],
      },

      extract: {
        formatted: `Vendor: Bob
Reference: RENT
Invoice date: 2026-01-01
Due date: 2026-01-01
Currency: MVR
Total: 10

Product: Rent
Description:
Quantity: 1
Unit price: 10
Account: Rent expense
Taxes: None
Journal: Bills

Payment journal: Bank
Payment method: Manual
Payment date: 2026-01-01
Payment amount: 10`,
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
        workflow={{ ...workflow, config }}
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
          providers: [
            { id: 'key', provider: 'openai', name: 'openai-key', model: 'GPT-5.6' },
            { id: 'ai', provider: 'openai', name: 'Vision', model: 'model' },
          ],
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
  await screen.findByText(/Required fields present/)
  expect(submit.mock.calls.filter(([r]) => r.body.op === 'extract')).toHaveLength(1)
  fireEvent.click(await screen.findByLabelText(/Attach bill/))
  fireEvent.click(screen.getByRole('button', { name: 'Payment slip' }))
  paste('slip.png')
  await screen.findByLabelText(/Attach slip/)
  await waitFor(() => expect(submit.mock.calls.filter(([r]) => r.body.op === 'extract')).toHaveLength(2))
  await screen.findByText(/Required fields present/)
  expect(submit.mock.calls.filter(([r]) => r.body.op === 'extract')[1][0].body).toMatchObject({
    bill: { name: 'source.png' },
    slip: { name: 'slip.png' },
  })
  expect(submit.mock.calls.some(([r]) => r.body.op === 'post')).toBe(false)
  expect(submit.mock.calls.some(([r]) => r.body.op === 'partners')).toBe(false)
  expect(screen.queryByLabelText('Partner search')).toBeNull()
  const button = screen.getByRole('button', { name: /Post \+ payment/ })
  const review = screen.getByLabelText('Extracted data') as HTMLTextAreaElement
  fireEvent.change(review, {
    target: { value: review.value.replace('Unit price: 10', 'Unit price: 3') },
  })
  expect(button).toBeDisabled()
  fireEvent.change(review, {
    target: {
      value: review.value
        .replace('Unit price: 3', 'Unit price: 10')
        .replace('RENT', 'EDITED')
        .replace('Vendor: Bob', 'Vendor: New vendor'),
    },
  })
  expect(button).toBeEnabled()
  fireEvent.change(screen.getByLabelText('Source text'), { target: { value: 'Receipt\nPaid' } })
  expect(screen.getByLabelText(/Add receipt text/)).toBeChecked()
  fireEvent.click(button)
  await screen.findByText(/Posted #77/)
  expect(submit.mock.calls.filter(([r]) => r.body.op === 'post').map(([r]) => r.body)).toMatchObject([
    {
      files: [{ name: 'slip.png' }],
      partner: 'New vendor',
      receiptNote: 'Receipt\nPaid',
      note: '',
      total: 10,
      reference: 'EDITED',
      lines: [{ product: 'Rent', quantity: 1, unitPrice: 10 }],
      payment: { date: '2026-01-01', amount: 10 },
    },
  ])
})
it('rejects unsupported clipboard file types', () => {
  expect(() => readSource(new File(['x'], 'other.svg', { type: 'image/svg+xml' }))).toThrow('PNG')
})

it('extracts on paste with openai-key for an unassigned workflow', async () => {
  const submit = setup({ ...workflow.config, aiId: null })
  await screen.findByText(/openai-key/)
  fireEvent.paste(window, {
    clipboardData: { files: [new File(['receipt'], 'bill.png', { type: 'image/png' })] },
  })
  await screen.findByText(/Required fields present/)
  expect(
    submit.mock.calls.filter(([r]) => r.body.op === 'extract').map(([r]) => r.body.automaticId),
  ).toEqual(['key'])
  expect(submit.mock.calls.some(([r]) => r.body.op === 'post')).toBe(false)
})

it.each([{ aiId: null, manualExtraction: true }, { aiId: 'disabled' }])(
  'keeps paste local for %o',
  async (selection) => {
    const submit = setup({ ...workflow.config, ...selection })
    await screen.findByText(/Register payment .*Bank/)
    fireEvent.paste(window, {
      clipboardData: { files: [new File(['receipt'], 'bill.png', { type: 'image/png' })] },
    })
    await screen.findByLabelText(/Attach bill/)
    expect(submit.mock.calls.some(([r]) => r.body.op === 'extract')).toBe(false)
  },
)
