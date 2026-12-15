export type Invoice = {
  id: string
  reference: string
  clientId: string
  customer: string
  label: string
  issued: string
  due: string
  currency: string
  amount: number
  paid: number
  payments: { id: string; receipt: string; day: string; amount: number }[]
}
export type Ledger = {
  today: string
  clients: { id: string; name: string; currencyCode: string }[]
  subscriptions: {
    id: string
    name: string
    clientId: string
    price: string
    currencyCode: string
    billingCycle: string
    updatedAt: string
    nextBillingDate: string | null
    currentPeriodStart: string | null
    startDate: string | null
    endDate: string | null
    autoRenew: boolean
  }[]
  invoices: Invoice[]
  runs: { reference: string; stage: string; moveId: number | null }[]
  costs: { clientId: string; name: string; currency: string; amount: number }[]
}
export function status(i: Invoice, today: string) {
  return i.paid === i.amount ? 'Paid' : i.due < today ? 'Overdue' : i.paid ? 'Partial' : 'Open'
}
export function summary(data: Ledger) {
  const map = new Map<
    string,
    { name: string; currency: string; amount: number; paid: number; cost: number }
  >()
  function row(id: string, currency: string, name: string) {
    const k = id + currency
    const item = map.get(k) ?? { name, currency, amount: 0, paid: 0, cost: 0 }
    map.set(k, item)
    return item
  }
  for (const i of data.invoices) {
    const r = row(i.clientId, i.currency, i.customer)
    r.amount += i.amount
    r.paid += i.paid
  }
  for (const c of data.costs) row(c.clientId, c.currency, c.name).cost += c.amount
  return Array.from(map.values())
}
