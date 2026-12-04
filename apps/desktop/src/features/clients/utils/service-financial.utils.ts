import type {
  BillingCycle,
  ClientService,
  ClientSubscription,
  Money,
} from '@social-medea/shared-types'

const monthlyFactors: Record<BillingCycle, number> = {
  one_time: 0,
  weekly: 52 / 12,
  monthly: 1,
  quarterly: 1 / 3,
  semi_annually: 1 / 6,
  annually: 1 / 12,
}

export function calculateServiceFinancials(
  services: ClientService[],
  subscriptions: ClientSubscription[]
) {
  const activeServices = services.filter(item =>
    item.archivedAt === null && item.status === 'active'
  )

  const activeSubscriptions = subscriptions.filter(item =>
    item.archivedAt === null && item.status === 'active'
  )

  const recurring = new Map<string, number>()
  const oneTime = new Map<string, number>()

  function add(
    target: Map<string, number>,
    price: Money,
    factor: number
  ) {
    const amount = Number(price.amount) * factor

    if (!Number.isFinite(amount)) return

    target.set(
      price.currencyCode,
      (target.get(price.currencyCode) ?? 0) + amount
    )
  }

  for (const service of activeServices) {
    if (service.subscriptionId !== null) continue

    if (service.billingCycle === 'one_time') {
      add(oneTime, service.price, 1)
    } else {
      add(
        recurring,
        service.price,
        monthlyFactors[service.billingCycle]
      )
    }
  }

  for (const subscription of activeSubscriptions) {
    add(
      recurring,
      subscription.price,
      monthlyFactors[subscription.billingCycle]
    )
  }

  const toMoney = (values: Map<string, number>): Money[] =>
    Array.from(values.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currencyCode, amount]) => ({
        currencyCode,
        amount: amount.toFixed(2),
      }))

  return {
    activeServiceCount: activeServices.length,
    activeSubscriptionCount: activeSubscriptions.length,
    monthlyRecurringRevenue: toMoney(recurring),
    oneTimeServiceValue: toMoney(oneTime),
  }
}
