import { z } from 'zod'

import {
  SERVICE_CATEGORIES,
  BILLING_CYCLES,
  CLIENT_SERVICE_STATUSES,
  DELIVERABLE_TYPES,
} from '@social-medea/shared-types'

const nameSchema = z.string().trim().min(2).max(150)

const nullableText = z.string().trim().max(2000)
  .nullable()
  .transform(value => value || null)

const idSchema = z.string().trim().min(1).max(128)

const dateSchema = z.iso.date().nullable()

export const moneySchema = z.strictObject({
  amount: z.string().trim()
    .regex(/^\d{1,10}(\.\d{1,2})?$/, 'Enter a valid amount'),
  currencyCode: z.string().trim().toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Enter a valid currency code'),
})

export const deliverableSchema = z.strictObject({
  name: nameSchema,
  type: z.enum(DELIVERABLE_TYPES),
  description: nullableText,
  quantity: z.number().int().positive().max(100000),
  period: z.enum([
    'one_time',
    'weekly',
    'monthly',
    'quarterly',
    'annually',
  ]),
})

const tagsSchema = z.array(
  z.string().trim().min(1).max(50)
).max(20).transform(tags => [...new Set(tags)])

export const serviceSchema = z.strictObject({
  name: nameSchema,
  description: nullableText,
  category: z.enum(SERVICE_CATEGORIES),
  defaultPrice: moneySchema.nullable(),
  defaultBillingCycle: z.enum(BILLING_CYCLES),
  deliverables: z.array(deliverableSchema).max(100),
  isActive: z.boolean(),
  tags: tagsSchema,
})

export const servicePackageSchema = z.strictObject({
  name: nameSchema,
  description: nullableText,
  items: z.array(z.strictObject({
    serviceId: idSchema,
    quantity: z.number().int().positive().max(1000),
    deliverables: z.array(deliverableSchema).max(100),
  })).min(1).max(100),
  price: moneySchema,
  billingCycle: z.enum(BILLING_CYCLES),
  isActive: z.boolean(),
  tags: tagsSchema,
}).refine(
  value => new Set(value.items.map(item => item.serviceId)).size
    === value.items.length,
  {
    path: ['items'],
    message: 'A service cannot appear twice in a package.',
  }
)

export const clientServiceSchema = z.strictObject({
  serviceId: idSchema,
  brandId: idSchema.nullable(),
  name: nameSchema,
  description: nullableText,
  status: z.enum(CLIENT_SERVICE_STATUSES),
  price: moneySchema,
  billingCycle: z.enum(BILLING_CYCLES),
  startDate: dateSchema,
  endDate: dateSchema,
  autoRenew: z.boolean(),
  deliverables: z.array(deliverableSchema).max(100),
  assignedTo: idSchema.nullable(),
  notes: nullableText,
}).refine(
  value => !value.startDate || !value.endDate ||
    value.endDate >= value.startDate,
  {
    path: ['endDate'],
    message: 'End date must not precede start date.',
  }
).refine(
  value => value.billingCycle !== 'one_time' || !value.autoRenew,
  {
    path: ['autoRenew'],
    message: 'One-time services cannot automatically renew.',
  }
)

export const subscriptionSchema = z.strictObject({
  packageId: idSchema,
  name: nameSchema,
  description: nullableText,
  status: z.enum(CLIENT_SERVICE_STATUSES),
  price: moneySchema,
  billingCycle: z.enum([
    'weekly',
    'monthly',
    'quarterly',
    'semi_annually',
    'annually',
  ]),
  startDate: dateSchema,
  endDate: dateSchema,
  currentPeriodStart: dateSchema,
  currentPeriodEnd: dateSchema,
  nextBillingDate: dateSchema,
  autoRenew: z.boolean(),
  notes: nullableText,
}).refine(
  value => !value.startDate || !value.endDate ||
    value.endDate >= value.startDate,
  {
    path: ['endDate'],
    message: 'End date must not precede start date.',
  }
).refine(
  value => !value.currentPeriodStart ||
    !value.currentPeriodEnd ||
    value.currentPeriodEnd >= value.currentPeriodStart,
  {
    path: ['currentPeriodEnd'],
    message: 'Invalid billing period.',
  }
)

export type ServiceRequest = z.infer<typeof serviceSchema>

export type ServicePackageRequest =
  z.infer<typeof servicePackageSchema>

export type ClientServiceRequest =
  z.infer<typeof clientServiceSchema>

export type SubscriptionRequest =
  z.infer<typeof subscriptionSchema>
