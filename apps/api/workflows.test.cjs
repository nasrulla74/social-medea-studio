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
    { id: 7, name: 'Sales', type: 'sale' },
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
            assert.deepEqual(args[0].invoice_line_ids.slice(1), [
              [0, 0, { display_type: 'line_note', name: 'Receipt\nPaid', sequence: 1000 }],
            ])
            return 12
          }
          if (model === 'ir.attachment') {
            if (method === 'fields_get') return { raw: { type: 'binary' } }
            if (method === 'read')
              return [
                {
                  id: 3,
                  res_id: 12,
                  res_model: 'account.move',
                  checksum: require('node:crypto').createHash('sha1').update('receipt').digest('hex'),
                },
              ]
            assert.equal(args[0].res_id, 12)
            assert.equal(args[0].raw, Buffer.from('receipt').toString('base64'))
            assert.equal('datas' in args[0], false)
            assert.equal(context.image_no_postprocess, true)
            return 3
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
        { ...input, receiptNote: 'Receipt\nPaid', note: config === sale ? 'receipt' : '' },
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

const {
  formatExtraction,
  accountingPrompt,
  buchaaFormat,
  readAccounting,
} = require('@social-medea/shared-types')
const { resolveProducts } = require('./dist/workflows/posting')
test('preserves Buchaa defaults and applies explicit date and price rules without inventing a payment', () => {
  const response = buchaaFormat
    .replace('Customer:', 'Customer: Sam')
    .replace('Invoice date:', 'Invoice date: 2026-12-09')
    .replace('Total:', 'Total: 2000.00')
    .replace('MVR', 'USD')
    .replace('Quantity: 1', 'Quantity: 9')
    .replace('H. Buchaa Sales', 'Wrong')
  const formatted = formatExtraction(buchaaFormat, response, accountingPrompt)
  const { top, lines, bottom } = readAccounting(formatted)
  assert.equal(top.Currency, 'MVR')
  assert.equal(top['Due date'], '2026-12-09')
  assert.equal(bottom['Payment date'], '2026-12-09')
  assert.equal(bottom['Payment amount'], '')
  assert.equal(lines[0].Quantity, '1')
  assert.equal(lines[0]['Unit price'], '2000.00')
  assert.equal(lines[0].Journal, 'H. Buchaa Sales')
  assert.throws(() => formatExtraction(buchaaFormat, response + '\nUnexpected: 1', accountingPrompt))
  assert.equal(
    readAccounting(formatExtraction(buchaaFormat, response, 'Return only available fields.')).top[
      'Due date'
    ],
    '',
  )
})
test('keeps each invoice line and rejects a changed journal before writing', async () => {
  const response = buchaaFormat
    .replace('Total:', 'Total: 20')
    .replace('Unit price:', 'Unit price: 8')
    .replace('Payment journal:', 'Product: Rent\nQuantity: 1\nUnit price: 12\nPayment journal:')
  const { lines } = readAccounting(formatExtraction(buchaaFormat, response, accountingPrompt))
  assert.deepEqual(
    lines.map((line) => line['Unit price']),
    ['8', '12'],
  )
  const data = {
    ...input,
    lines: lines.map((line) => ({
      product: line.Product,
      description: '',
      quantity: 1,
      unitPrice: Number(line['Unit price']),
      taxes: 'None',
      journal: '#7',
      account: '#5',
    })),
  }
  const client = {
    partners: async () => [{ id: 1, name: 'Sam' }],
    call: async (model) =>
      model === 'product.product' ? [{ name: lines[0].Product, id: 23, active: true }] : [],
  }
  assert.deepEqual(await preflight(client, sale, cat, data), { id: 1, name: 'Sam' })
  const products = await resolveProducts(client, sale, data)
  assert.equal(products.get(lines[0].Product), 23)
  let created
  await assert.rejects(
    postDocument(
      {
        call: async (model, method, args) => {
          if (method === 'create') {
            created = args[0]
            return 1
          }
          throw new Error('mock stop')
        },
      },
      sale,
      cat,
      data,
      async () => {},
      products,
    ),
    /mock stop/,
  )
  assert.deepEqual(
    created.invoice_line_ids.map((cmd) => [cmd[2].product_id, cmd[2].price_unit]),
    [
      [23, 8],
      [23, 12],
    ],
  )
  data.lines[0].journal = '#8'
  await assert.rejects(preflight(client, sale, cat, data), /journal/)
  data.lines[0].journal = '#7'
  data.lines[0].quantity = 2
  await assert.rejects(preflight(client, sale, cat, data), /Total/)
})

test('automatic extraction requires a unique named OpenAI connection and respects explicit choices', () => {
  const { extractionId } = require('@social-medea/shared-types')
  const key = { id: 'a', name: 'OpenAI-Key', provider: 'openai' }
  const legacy = { aiId: null }
  assert.equal(extractionId(legacy, [key]), 'a')
  assert.equal(extractionId(legacy, [key, { ...key, id: 'b' }]), null)
  assert.equal(extractionId(legacy, [{ ...key, provider: 'openrouter' }]), null)
  assert.equal(extractionId(legacy, [{ ...key, name: 'other' }]), null)
  assert.equal(extractionId({ ...legacy, manualExtraction: true }, [key]), null)
  assert.equal(extractionId({ aiId: 'b' }, [key]), 'b')
})

const { createMissing } = require('./dist/workflows/posting')
for (const config of [bill, sale]) {
  test('creates missing company records once for ' + config.kind, async () => {
    const created = []
    const client = {
      call: async (model, op, args, options, ctx) => {
        if (op === 'search_read') {
          assert.deepEqual(args[0][0], ['company_id', 'in', [false, 1]])
          assert.equal(ctx.active_test, false)
          return []
        }
        assert.equal(op, 'create')
        created.push([model, args[0]])
        return created.length
      },
    }
    const data = {
      ...input,
      partner: 'New name',
      lines: ['Rent', 'RENT', ''].map((product) => ({
        product,
        description: 'line',
        unitPrice: 5,
        quantity: 1,
      })),
      total: 15,
    }
    const partner = await preflight(client, config, cat, data)
    const products = await resolveProducts(client, config, data)
    assert.equal(created.length, 0)
    assert.equal(await createMissing(client, config, data, partner, products), 2)
    assert.deepEqual(created, [
      ['product.product', { name: 'Rent', type: 'service', company_id: 1 }],
      [
        'res.partner',
        { name: 'New name', company_id: 1, [config === sale ? 'customer_rank' : 'supplier_rank']: 1 },
      ],
    ])
    assert.deepEqual(
      [...products],
      [
        ['Rent', 1],
        ['RENT', 1],
      ],
    )
  })
}
test('reuses an existing partner and product and checks for duplicates by ID', async () => {
  const data = { ...input, partner: 'Sam', lines: [{ product: 'rent', quantity: 1, unitPrice: 20 }] }
  const client = {
    call: async (model, op, args) => {
      if (model === 'account.move') {
        assert.deepEqual(args[0][2], ['partner_id', '=', 9])
        return []
      }
      assert.equal(op, 'search_read')
      return model === 'res.partner'
        ? [{ id: 9, name: 'SAM', active: true }]
        : [{ id: 88, name: 'Rent', active: true }]
    },
  }
  const partner = await preflight(client, bill, cat, data)
  const products = await resolveProducts(client, bill, data)
  assert.equal(await createMissing(client, bill, data, partner, products), 9)
  assert.equal(products.get('rent'), 88)
})
test('ambiguous or archived records block creation', async () => {
  for (const active of [true, false]) {
    const row = { id: 1, name: 'Sam', active }
    const client = { call: async () => (active ? [row, { ...row, id: 2 }] : [row]) }
    const expected = active ? /Multiple/ : /archived/
    await assert.rejects(preflight(client, bill, cat, { ...input, partner: 'Sam' }), expected)
    await assert.rejects(resolveProducts(client, bill, { lines: [{ product: 'Sam' }] }), expected)
  }
})

test('selects legacy attachment encoding or fails before creating an unsupported draft', async () => {
  const { attachmentField } = require('./dist/workflows/posting')
  assert.equal(
    await attachmentField({
      call: async () => ({ datas: { type: 'binary' }, raw: { type: 'binary' } }),
    }),
    'datas',
  )
  const calls = []
  await assert.rejects(
    postDocument(
      {
        call: async (model, method) => {
          calls.push(method)
          return {}
        },
      },
      sale,
      cat,
      { ...input, note: 'receipt' },
      async () => {},
    ),
    /attachment fields/,
  )
  assert.deepEqual(calls, ['fields_get'])
})
