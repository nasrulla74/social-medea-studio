import type { EntryKind } from './workflows.js'

export const accountingPrompt = `Extract accounting document information from the supplied source.

Follow the configured output format exactly.

Rules:
- Keep existing values unchanged, except where explicitly instructed below.
- Do not invent missing information.
- Leave unavailable values blank.
- Use YYYY-MM-DD for dates.
- Use numeric quantities and amounts.
- Repeat the Product block for each invoice line.
- Return only the requested fields.
- Do not include Markdown formatting.
- Fill Due date with Invoice date.
- Fill Payment date with Invoice date.
- Payment amount: Use Amount.
- Unit price: Use Total.`

export function accountingFormat(
  kind: EntryKind,
  defaults: {
    currency?: string
    account?: string
    journal?: string
    bank?: string
    method?: string
    product?: string
    partner?: string
  } = {},
) {
  return `${kind.startsWith('out_') ? 'Customer' : 'Vendor'}: ${defaults.partner ?? ''}
Reference:
Invoice date:
Due date:
Currency: ${defaults.currency ?? ''}
Total:

Product: ${defaults.product ?? ''}
Description:
Quantity: 1
Unit price:
Account: ${defaults.account ?? ''}
Taxes: None
Journal: ${defaults.journal ?? ''}

Payment journal: ${defaults.bank ?? ''}
Payment method: ${defaults.method ?? ''}
Payment date:
Payment amount:`.replace(/ +$/gm, '')
}
export const buchaaFormat = accountingFormat('out_invoice', {
  currency: 'MVR',
  product: 'H. Buchaa Ground and 1st Floor',
  account: '460003 H. Buchaa - Income',
  journal: 'H. Buchaa Sales',
  bank: 'Bank',
  method: 'Manual Payment',
})

const header = ['Customer', 'Vendor', 'Reference', 'Invoice date', 'Due date', 'Currency', 'Total']
const product = ['Product', 'Description', 'Quantity', 'Unit price', 'Account', 'Taxes', 'Journal']
const payment = ['Payment journal', 'Payment method', 'Payment date', 'Payment amount']
type Fields = Record<string, string>
export function readAccounting(text: string) {
  const top: Fields = {},
    lines: Fields[] = [],
    bottom: Fields = {}
  let current = top
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue
    const colon = raw.indexOf(':')
    const key = raw.slice(0, colon).trim()
    if (colon < 1 || ![...header, ...product, ...payment].includes(key))
      throw Error('Unexpected field. Use one labeled field per line.')
    if (key === 'Product' && current !== bottom) {
      if (lines.length >= 50) throw Error('Use at most 50 product lines.')
      current = {}
      lines.push(current)
    }
    if (payment.includes(key)) current = bottom
    if (
      !(current === top ? header : current === bottom ? payment : product).includes(key) ||
      Object.hasOwn(current, key)
    )
      throw Error('Duplicate or misplaced field ' + key + '.')
    current[key] = raw.slice(colon + 1).trim()
  }
  if (!lines.length || 'Customer' in top === 'Vendor' in top)
    throw Error('Include Customer or Vendor and at least one Product block.')
  return { top, lines, bottom }
}
export function validateFormat(text: string) {
  const { top, lines } = readAccounting(text)
  if (lines.length !== 1) throw Error('Use one repeatable Product block in the template.')
  for (const key of ['Reference', 'Invoice date', 'Currency', 'Total'])
    if (!(key in top)) throw Error('Include ' + key + ' in the output format.')
  for (const key of ['Quantity', 'Unit price'])
    if (!(key in lines[0])) throw Error('Include ' + key + ' in the Product block.')
}
export function formatExtraction(template: string, answer: string, prompt: string) {
  validateFormat(template)
  const defaults = readAccounting(template),
    received = readAccounting(answer)
  function fill(base: Fields, values: Fields) {
    if (Object.keys(values).some((k) => !(k in base))) throw Error('Unexpected field in extraction.')
    return Object.fromEntries(
      Object.entries(base).map(([key, value]) => [key, value || values[key] || '']),
    )
  }
  const top = fill(defaults.top, received.top),
    bottom = fill(defaults.bottom, received.bottom)
  const lines = received.lines.map((line) => fill(defaults.lines[0], line))
  if ('Due date' in top && /fill due date with invoice date/i.test(prompt))
    top['Due date'] = top['Invoice date']
  if ('Payment date' in bottom && /fill payment date with invoice date/i.test(prompt))
    bottom['Payment date'] = top['Invoice date']
  // A document total can only stand in for one line. Multiple lines must balance independently.
  if (lines.length === 1 && /unit price:\s*use total/i.test(prompt)) lines[0]['Unit price'] = top.Total
  return [top, ...lines, bottom]
    .map((group) =>
      Object.entries(group)
        .map(([k, v]) => k + ':' + (v ? ' ' + v : ''))
        .join('\n'),
    )
    .filter(Boolean)
    .join('\n\n')
}
