import type {
  Service as DatabaseService,
  ServicePackage as DatabasePackage,
  ServicePackageItem as DatabasePackageItem,
} from '@social-medea/database'

import type {
  Service,
  ServicePackage,
} from '@social-medea/shared-types'

type AuditRecord = {
  id: string
  workspaceId: string
  createdAt: Date
  updatedAt: Date
  archivedAt: Date | null
  createdBy: string | null
  updatedBy: string | null
  archivedBy: string | null
}

export function mapAudit(record: AuditRecord) {
  return {
    id: record.id,
    workspaceId: record.workspaceId,

    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    archivedAt: record.archivedAt?.toISOString() ?? null,

    createdBy: record.createdBy,
    updatedBy: record.updatedBy,
    archivedBy: record.archivedBy,
  }
}

export function mapService(
  record: DatabaseService
): Service {
  return {
    ...mapAudit(record),

    code: record.code,
    name: record.name,
    description: record.description,

    category: record.category as Service['category'],

    defaultPrice:
      record.defaultPrice !== null &&
      record.currencyCode !== null
        ? {
            amount: record.defaultPrice.toFixed(2),
            currencyCode: record.currencyCode,
          }
        : null,

    defaultBillingCycle: record.billingCycle,

    deliverables:
      record.deliverables as unknown as Service['deliverables'],

    isActive: record.isActive,
    tags: record.tags,
  }
}

export function mapServicePackage(
  record: DatabasePackage & {
    items: DatabasePackageItem[]
  }
): ServicePackage {
  return {
    ...mapAudit(record),

    code: record.code,
    name: record.name,
    description: record.description,

    price: {
      amount: record.price.toFixed(2),
      currencyCode: record.currencyCode,
    },

    billingCycle: record.billingCycle,

    items: record.items.map(item => ({
      serviceId: item.serviceId,
      quantity: item.quantity,

      deliverables:
        item.deliverables as unknown as
          ServicePackage['items'][number]['deliverables'],
    })),

    isActive: record.isActive,
    tags: record.tags,
  }
}

export function toDatabaseDate(value: string | null) {
  return value
    ? new Date(`${value}T00:00:00.000Z`)
    : null
}

export function toDateString(value: Date | null) {
  return value?.toISOString().slice(0, 10) ?? null
}
