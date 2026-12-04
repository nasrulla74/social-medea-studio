import type {
  Service,
  ServicePackage,
  ClientService,
  ClientSubscription,
} from '@social-medea/shared-types'

import type {
  ServiceRequest,
  ServicePackageRequest,
  ClientServiceRequest,
  SubscriptionRequest,
} from '../../schemas/service-management.schema'

export function serviceDefaults(
  record?: Service
): ServiceRequest {
  return {
    name: record?.name ?? '',
    description: record?.description ?? null,
    category: record?.category ?? 'other',
    defaultPrice: record?.defaultPrice ?? {
      amount: '0',
      currencyCode: 'MVR',
    },
    defaultBillingCycle: record?.defaultBillingCycle ?? 'monthly',
    deliverables: structuredClone(record?.deliverables ?? []),
    isActive: record?.isActive ?? true,
    tags: [...(record?.tags ?? [])],
  }
}

export function packageDefaults(
  record?: ServicePackage
): ServicePackageRequest {
  return {
    name: record?.name ?? '',
    description: record?.description ?? null,
    items: structuredClone(record?.items ?? []),
    price: record?.price ?? {
      amount: '0',
      currencyCode: 'MVR',
    },
    billingCycle: record?.billingCycle ?? 'monthly',
    isActive: record?.isActive ?? true,
    tags: [...(record?.tags ?? [])],
  }
}

export function assignmentDefaults(
  service?: Service,
  record?: ClientService
): ClientServiceRequest {
  return {
    serviceId: record?.serviceId ?? service?.id ?? '',
    brandId: record?.brandId ?? null,
    name: record?.name ?? service?.name ?? '',
    description: record?.description ?? service?.description ?? null,
    status: record?.status ?? 'draft',
    price: record?.price ?? service?.defaultPrice ?? {
      amount: '0',
      currencyCode: 'MVR',
    },
    billingCycle: record?.billingCycle ??
      service?.defaultBillingCycle ?? 'monthly',
    startDate: record?.startDate ?? null,
    endDate: record?.endDate ?? null,
    autoRenew: record?.autoRenew ?? false,
    deliverables: structuredClone(
      record?.deliverables ?? service?.deliverables ?? []
    ),
    assignedTo: record?.assignedTo ?? null,
    notes: record?.notes ?? null,
  }
}

export function subscriptionDefaults(
  servicePackage?: ServicePackage,
  record?: ClientSubscription
): SubscriptionRequest {
  const cycle = servicePackage?.billingCycle

  return {
    packageId: record?.packageId ?? servicePackage?.id ?? '',
    name: record?.name ?? servicePackage?.name ?? '',
    description: record?.description ??
      servicePackage?.description ?? null,
    status: record?.status ?? 'draft',
    price: record?.price ?? servicePackage?.price ?? {
      amount: '0',
      currencyCode: 'MVR',
    },
    billingCycle: record?.billingCycle ??
      (cycle && cycle !== 'one_time' ? cycle : 'monthly'),
    startDate: record?.startDate ?? null,
    endDate: record?.endDate ?? null,
    currentPeriodStart: record?.currentPeriodStart ?? null,
    currentPeriodEnd: record?.currentPeriodEnd ?? null,
    nextBillingDate: record?.nextBillingDate ?? null,
    autoRenew: record?.autoRenew ?? true,
    notes: record?.notes ?? null,
  }
}

export function formatServiceLabel(value: string) {
  return value
    .split('_')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function formatServiceMoney(
  price?: { amount: string; currencyCode: string } | null
) {
  if (!price) return '—'

  return `${price.currencyCode} ${Number(price.amount).toLocaleString(
    'en-US',
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  )}`
}
