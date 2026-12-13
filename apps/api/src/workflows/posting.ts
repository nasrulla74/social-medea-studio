import { z } from 'zod'
import type { Catalogue, WorkflowConfig } from '@social-medea/shared-types'
import { ensure, relation, type Client } from './odoo'
import type { Posting } from './schemas'

const id = z.int().positive()
const move = z.object({
  id,
  state: z.string(),
  move_type: z.string(),
  company_id: relation,
  journal_id: relation,
  currency_id: relation,
  partner_id: relation,
  amount_total: z.number(),
  amount_residual: z.number(),
  payment_state: z.string(),
  name: z.union([z.string(), z.literal(false)]),
})
function matchesMapping(label: string | undefined, item: { id: number; name: string } | undefined) {
  if (!label) return true
  const norm = (v: string) => v.trim().replace(/\s+/g, ' ').toLowerCase()
  return !!item && (label === '#' + item.id || norm(label) === norm(item.name))
}

export async function resolveProducts(client: Client, w: WorkflowConfig, p: Posting) {
  const result = new Map<string, number>()
  const names = [...new Set(p.lines?.map((l) => l.product).filter(Boolean))]
  if (!names.length) return result
  const rows = z.array(z.object({ id, name: z.string() })).parse(
    await client.call(
      'product.product',
      'search_read',
      [
        [
          ['company_id', 'in', [false, w.company]],
          ['name', 'in', names],
        ],
      ],
      { fields: ['name'], limit: 501 },
    ),
  )
  ensure(rows.length <= 500, 'Too many product variants. Check the product names.')
  for (const name of names) {
    const found = rows.filter((row) => row.name === name)
    ensure(
      found.length === 1,
      'Choose a unique existing Odoo product named “' +
        name +
        '” or clear Product and enter a description.',
    )
    result.set(name, found[0].id)
  }
  return result
}

export async function preflight(client: Client, w: WorkflowConfig, cat: Catalogue, p: Posting) {
  ensure(!p.due || p.due >= p.date, 'Due date cannot be earlier than the document date.')
  ensure(p.currency === cat.currency.name, 'Use the selected company currency.')
  for (const amount of [p.total, p.payment?.amount ?? p.total]) {
    ensure(
      Math.abs(amount - Math.round(amount / cat.rounding) * cat.rounding) < 0.000001,
      'Check the currency rounding.',
    )
  }
  if (p.payment)
    ensure(
      w.paymentJournal && w.method && p.payment.amount <= p.total,
      'Configure a payment method and enter a payment up to the document total.',
    )
  if (p.lines) {
    const account = (w.kind.startsWith('out_') ? cat.income : cat.expense).find(
      (item) => item.id === w.account,
    )
    const journal = cat.journals.find((item) => item.id === w.journal)
    let sum = 0
    for (const line of p.lines) {
      ensure(line.product || line.description, 'Enter a product or description on every line.')
      ensure(!line.taxes || /^none$/i.test(line.taxes), 'Only tax-free lines are supported.')
      ensure(
        matchesMapping(line.account, account) && matchesMapping(line.journal, journal),
        'Line account or journal differs from Configuration. Check the workflow mapping.',
      )
      sum += Math.round((line.quantity * line.unitPrice) / cat.rounding + 1e-8) * cat.rounding
    }
    ensure(Math.abs(sum - p.total) < cat.rounding / 2, 'Quantities and unit prices do not match Total.')
    if (p.payment) {
      const bank = cat.journals.find((j) => j.id === w.paymentJournal)
      const method = bank && [...bank.inbound, ...bank.outbound].find((m) => m.id === w.method)
      ensure(
        matchesMapping(p.payment.journal, bank) && matchesMapping(p.payment.method, method),
        'Payment journal or method differs from Configuration.',
      )
    }
  }
  const [partner] = await client.partners('', p.partner)
  ensure(partner?.id === p.partner, 'Select a partner available in this company.')
  const matches = await client.call(
    'account.move',
    'search',
    [
      [
        ['company_id', '=', w.company],
        ['move_type', '=', w.kind],
        ['partner_id', '=', p.partner],
        ['ref', '=', p.reference],
        ['state', '!=', 'cancel'],
      ],
    ],
    { limit: 1 },
  )
  ensure(
    z.array(id).parse(matches).length === 0,
    'An Odoo document already exists for this partner and reference. Check Odoo before proceeding.',
  )
  return partner.name
}
export async function postDocument(
  client: Client,
  w: WorkflowConfig,
  cat: Catalogue,
  p: Posting,
  checkpoint: (stage: string, moveId?: number) => Promise<void>,
  products = new Map<string, number>(),
) {
  const { call } = client
  const moveId = id.parse(
    await call('account.move', 'create', [
      {
        company_id: w.company,
        move_type: w.kind,
        journal_id: w.journal,
        partner_id: p.partner,
        ref: p.reference,
        currency_id: cat.currency.id,
        invoice_date: p.date,
        ...(p.due ? { invoice_date_due: p.due } : {}),
        invoice_line_ids: (
          p.lines ?? [{ product: '', description: p.description, quantity: 1, unitPrice: p.total }]
        ).map((line) => [
          0,
          0,
          {
            ...(line.product ? { product_id: products.get(line.product) } : {}),
            name: line.description || line.product,
            quantity: line.quantity,
            price_unit: line.unitPrice,
            account_id: w.account,
            tax_ids: [[6, 0, []]],
          },
        ]),
      },
    ]),
  )
  await checkpoint('Verifying draft', moveId)
  async function verify(state: string) {
    const [record] = z
      .array(move)
      .parse(await call('account.move', 'read', [[moveId]], { fields: Object.keys(move.shape) }))
    ensure(
      record &&
        record.id === moveId &&
        record.state === state &&
        record.move_type === w.kind &&
        record.company_id[0] === w.company &&
        record.journal_id[0] === w.journal &&
        record.partner_id[0] === p.partner &&
        record.currency_id[0] === cat.currency.id &&
        Math.abs(record.amount_total - p.total) < cat.rounding / 2,
      'Document identity, state or total changed. Check Odoo.',
    )
    return record
  }
  await verify('draft')
  const files: { name: string; mime: string; data: string }[] = [...p.files]
  if (p.note)
    files.push({ name: 'source.txt', mime: 'text/plain', data: Buffer.from(p.note).toString('base64') })
  for (const file of files) {
    await checkpoint('Attaching document')
    id.parse(
      await call('ir.attachment', 'create', [
        {
          res_model: 'account.move',
          res_id: moveId,
          name: file.name,
          mimetype: file.mime,
          datas: file.data,
          type: 'binary',
        },
      ]),
    )
  }
  await checkpoint('Posting document')
  await call('account.move', 'action_post', [[moveId]])
  let result = await verify('posted')
  if (p.payment) {
    ensure(
      p.payment.amount <= result.amount_residual + 0.000001,
      'Payment exceeds the current outstanding balance.',
    )
    await checkpoint('Preparing payment')
    const context = { active_model: 'account.move', active_id: moveId, active_ids: [moveId] }
    const wizard = id.parse(
      await call(
        'account.payment.register',
        'create',
        [
          {
            journal_id: w.paymentJournal,
            payment_method_line_id: w.method,
            currency_id: cat.currency.id,
            payment_date: p.payment.date,
            amount: p.payment.amount,
          },
        ],
        {},
        context,
      ),
    )
    await checkpoint('Registering payment')
    await call('account.payment.register', 'action_create_payments', [[wizard]], {}, context)
    result = await verify('posted')
    ensure(
      Math.abs(result.amount_residual - (p.total - p.payment.amount)) < cat.rounding / 2,
      'Payment response received but balance differs. Check reconciliation in Odoo.',
    )
  }
  return {
    moveId,
    message:
      (result.name || '#' + moveId) +
      ' · ' +
      result.payment_state +
      ' · Due ' +
      result.amount_residual +
      ' ' +
      cat.currency.name,
  }
}
