import { readAccounting } from '@social-medea/shared-types'

function decimal(value: string, label: string, zero = false) {
  if (!/^\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(Number(value)) || (!zero && Number(value) <= 0))
    throw Error('Check ' + label + '. Use a number without thousands separators.')
  return Number(value)
}
function date(value: string, label: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    throw Error('Enter ' + label + ' as YYYY-MM-DD.')
  return value
}
export function readReview(text: string, pay: boolean, currency: string, rounding: number) {
  try {
    const { top, lines, bottom } = readAccounting(text)
    if (!top.Reference) throw Error('Enter a unique reference.')
    const total = decimal(top.Total, 'Total')
    const invoice = date(top['Invoice date'], 'Invoice date')
    if (top.Currency !== currency) throw Error('Currency must match ' + currency + '.')
    let sum = 0
    const items = lines.map((line, index) => {
      const product = line.Product,
        description = line.Description || ''
      if (!product && !description)
        throw Error('Enter Product or Description on line ' + (index + 1) + '.')
      const quantity = decimal(line.Quantity, 'Quantity')
      const unitPrice = decimal(line['Unit price'], 'Unit price', true)
      if (line.Taxes && !/^none$/i.test(line.Taxes)) throw Error('Only tax-free entries are supported.')
      sum += Math.round((quantity * unitPrice) / rounding + 1e-8) * rounding
      return {
        product,
        description,
        quantity,
        unitPrice,
        account: line.Account || '',
        taxes: line.Taxes || '',
        journal: line.Journal || '',
      }
    })
    if (Math.abs(total - sum) >= rounding / 2) throw Error('Product line amounts must add up to Total.')
    const payment = pay
      ? {
          date: date(bottom['Payment date'], 'Payment date'),
          amount: decimal(bottom['Payment amount'], 'Payment amount'),
          journal: bottom['Payment journal'] || '',
          method: bottom['Payment method'] || '',
        }
      : null
    if (payment && payment.amount > total) throw Error('Payment amount cannot exceed Total.')
    return {
      data: {
        reference: top.Reference,
        date: invoice,
        due: top['Due date'] ? date(top['Due date'], 'Due date') : null,
        total,
        currency,
        description: items[0].description || items[0].product,
        lines: items,
        payment,
      },
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Check extracted fields.' }
  }
}
export function counterparty(text: string) {
  return text.match(/^(?:Customer|Vendor):[ \t]*(.*)$/m)?.[1]?.trim() || ''
}
