import type {
  ClientService as DatabaseAssignment,
  ClientSubscription as DatabaseSubscription,
} from '@social-medea/database'

import type {
  ClientService,
  ClientSubscription,
} from '@social-medea/shared-types'

import {
  mapAudit,
  toDateString,
} from '../services/services.mapper'

export function mapAssignment(
  record: DatabaseAssignment
): ClientService {
  return {
    ...mapAudit(record),

    clientId: record.clientId,
    brandId: record.brandId,
    serviceId: record.serviceId,
    subscriptionId: record.subscriptionId,

    name: record.name,
    description: record.description,

    category: record.category as ClientService['category'],
    status: record.status as ClientService['status'],

    price: {
      amount: record.price.toFixed(2),
      currencyCode: record.currencyCode,
    },

    billingCycle: record.billingCycle,

    startDate: toDateString(record.startDate),
    endDate: toDateString(record.endDate),

    autoRenew: record.autoRenew,

    deliverables:
      record.deliverables as unknown as
        ClientService['deliverables'],

    assignedTo: record.assignedTo,
    notes: record.notes,
  }
}

export function mapSubscription(
  record: DatabaseSubscription
): ClientSubscription {
  return {
    ...mapAudit(record),

    clientId: record.clientId,
    packageId: record.packageId,

    name: record.name,
    description: record.description,

    status:
      record.status as ClientSubscription['status'],

    price: {
      amount: record.price.toFixed(2),
      currencyCode: record.currencyCode,
    },

    billingCycle:
      record.billingCycle as
        ClientSubscription['billingCycle'],

    startDate: toDateString(record.startDate),
    endDate: toDateString(record.endDate),

    currentPeriodStart:
      toDateString(record.currentPeriodStart),

    currentPeriodEnd:
      toDateString(record.currentPeriodEnd),

    nextBillingDate:
      toDateString(record.nextBillingDate),

    cancelledAt:
      toDateString(record.cancelledAt),

    autoRenew: record.autoRenew,
    notes: record.notes,
  }
}
