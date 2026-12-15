export function cents(value: string) {
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(value))
    throw Error('Use a positive amount with at most two decimal places.')
  const [whole, fraction = ''] = value.split('.')
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (amount > 2000000000) throw Error('Amount exceeds 20,000,000.')
  return amount
}
export function money(value: number, currency: string) {
  return (
    currency +
    ' ' +
    (value / 100).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  )
}
