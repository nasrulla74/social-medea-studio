const { test } = require('node:test')
const assert = require('node:assert/strict')
const { connect, publicAddress, origin, destination } = require('./dist/workflows/odoo')
const { postDocument, preflight } = require('./dist/workflows/posting')
const { posting } = require('./dist/workflows/schemas')

const cat = {
  company: { id: 1 },
  currency: { id: 4, name: 'MVR' },
  rounding: 0.01,
  income: [{ id: 5 }],
  expense: [{ id: 6 }],
  journals: [
    { id: 7, type: 'sale' },
    { id: 8, type: 'purchase' },
    { id: 9, type: 'bank', inbound: [{ id: 10 }], outbound: [{ id: 11 }] },
  ],
}
const sale = { kind: 'out_invoice', company: 1, journal: 7, account: 5, paymentJournal: 9, method: 10 }
const bill = { ...sale, kind: 'in_invoice', journal: 8, account: 6, method: 11 }
const input = {
  partner: 1,
  reference: 'Test',
  date: '2026-01-01',
  due: null,
  total: 20,
  currency: 'MVR',
  description: 'Consulting',
  payment: { amount: 10, date: '2026-01-02' },
  files: [],
  note: '',
}

test('requires HTTPS without credentials and rejects private and link-local addresses', () => {
  for (const address of [
    'http://example.org',
    'https://name@example.org',
    'https://localhost',
    'https://example.org/path',
  ])
    assert.throws(() => origin(address))
  for (const ip of ['10.1.1.1', '127.0.0.1', '169.254.169.254', '172.16.4.5', '192.168.1.1'])
    assert.equal(publicAddress(ip), false)
})
test('enforces Odoo company access and prevents context overrides', async () => {
  const client = await connect(
    { database: 'demo', login: 'operator' },
    'secret',
    async ({ id, params: { method, args } }) => {
      if (method === 'authenticate') return { id, result: 3 }
      if (args[3] === 'res.users') return { id, result: [{ company_ids: [1] }] }
      if (args[3] === 'res.company') return { id, result: [{ id: 1, display_name: 'Company' }] }
      assert.deepEqual(args[6].context.allowed_company_ids, [1])
      return { id, result: [] }
    },
  )
  assert.throws(() => client.company(2))
  await client.company(1).call('account.move', 'search', [[]], {}, { allowed_company_ids: [2] })
})
test('maps sales, purchases and credit payment directions and rejects stale accounts', () => {
  destination(sale, cat)
  destination(bill, cat)
  destination({ ...bill, kind: 'in_refund', method: 10 }, cat)
  destination({ ...sale, kind: 'out_refund', method: 11 }, cat)
  for (const patch of [{ account: 6 }, { company: 2 }, { journal: 8 }, { method: 11 }]) {
    assert.throws(() => destination({ ...sale, ...patch }, cat))
  }
})
test('rejects duplicate references, overpayments, wrong currency and injected remote commands', async () => {
  const client = { partners: async () => [{ id: 1 }], call: async () => [100] }
  await assert.rejects(preflight(client, bill, cat, input), /already exists/)
  await assert.rejects(preflight(client, bill, cat, { ...input, payment: { amount: 100 } }), /payment/)
  await assert.rejects(preflight(client, bill, cat, { ...input, currency: 'USD' }), /currency/)
  const data = {
    ...input,
    id: '43121953-ce6a-4d9c-8336-0e088a23e260',
    revision: 1,
    connectionRevision: 1,
  }
  assert.ok(posting.safeParse(data).success)
  assert.equal(posting.safeParse({ ...data, method: 'write' }).success, false)
})
for (const config of [sale, bill]) {
  test(
    'posts ' + config.kind + ' with the mapped account and optional attachment and payment',
    async () => {
      let posted = false,
        paid = false
      const calls = []
      const client = {
        call: async (model, method, args, options, context) => {
          calls.push(model + '.' + method)
          if (model === 'account.move' && method === 'create') {
            assert.equal(args[0].invoice_line_ids[0][2].account_id, config.account)
            return 12
          }
          if (method === 'read')
            return [
              {
                id: 12,
                state: posted ? 'posted' : 'draft',
                move_type: config.kind,
                company_id: [1, 'Example'],
                partner_id: [1, 'Partner'],
                currency_id: [4, 'MVR'],
                journal_id: [config.journal, 'Journal'],
                amount_total: 20,
                amount_residual: paid ? 10 : 20,
                payment_state: paid ? 'partial' : 'not_paid',
                name: 'TEST',
              },
            ]
          if (model === 'ir.attachment') {
            assert.equal(args[0].res_id, 12)
            return 3
          }
          if (method === 'action_post') {
            posted = true
            return false
          }
          assert.deepEqual(context.active_ids, [12])
          if (method === 'create') {
            assert.equal(args[0].payment_method_line_id, config.method)
            return 9
          }
          paid = true
          return true
        },
      }
      const result = await postDocument(
        client,
        config,
        cat,
        { ...input, note: config === sale ? 'receipt' : '' },
        async () => {},
      )
      assert.match(result.message, /partial/)
      assert.equal(calls.includes('ir.attachment.create'), config === sale)
      assert.equal(
        calls.filter((s) => s === 'account.payment.register.action_create_payments').length,
        1,
      )
    },
  )
}
test('does not post a draft with a different total', async () => {
  const calls = []
  const client = {
    call: async (model, method) => {
      calls.push(method)
      if (method === 'create') return 12
      return [
        {
          id: 12,
          state: 'draft',
          move_type: 'in_invoice',
          company_id: [1, 'Co'],
          partner_id: [1, 'P'],
          currency_id: [4, 'MVR'],
          journal_id: [8, 'Bills'],
          amount_total: 21,
          amount_residual: 21,
          payment_state: 'not_paid',
          name: false,
        },
      ]
    },
  }
  await assert.rejects(
    postDocument(client, bill, cat, input, async () => {}),
    /total changed/,
  )
  assert.deepEqual(calls, ['create', 'read'])
})
