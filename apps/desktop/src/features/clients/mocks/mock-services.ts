import type {
  Service,
  ClientService,
} from '@social-medea/shared-types'

import { MOCK_CLIENTS } from './mock-clients'
import { MOCK_BRANDS } from './mock-brands'

import {
  createMockId,
  createMockEntity,
} from './mock-config'

export const MOCK_SERVICE_CATALOG: Service[] = [
  {
    ...createMockEntity(
      createMockId('service', 1)
    ),

    code: 'SV-00001',
    name: 'Social Media Management',

    description:
      'Monthly social media content and account management.',

    category: 'social_media_management',

    defaultPrice: {
      amount: '5000.00',
      currencyCode: 'MVR',
    },

    defaultBillingCycle: 'monthly',

    deliverables: [
      {
        name: 'Social media posts',
        type: 'social_post',
        description: null,
        quantity: 12,
        period: 'monthly',
      },
      {
        name: 'Short-form videos',
        type: 'reel',
        description: null,
        quantity: 4,
        period: 'monthly',
      },
      {
        name: 'Performance report',
        type: 'report',
        description: null,
        quantity: 1,
        period: 'monthly',
      },
    ],

    isActive: true,
    tags: ['monthly', 'social'],
  },
  {
    ...createMockEntity(
      createMockId('service', 2)
    ),

    code: 'SV-00002',
    name: 'Graphic Design',
    description: 'Creative design services.',
    category: 'graphic_design',

    defaultPrice: {
      amount: '2500.00',
      currencyCode: 'MVR',
    },

    defaultBillingCycle: 'monthly',

    deliverables: [
      {
        name: 'Graphic designs',
        type: 'graphic',
        description: null,
        quantity: 10,
        period: 'monthly',
      },
    ],

    isActive: true,
    tags: ['creative'],
  },
  {
    ...createMockEntity(
      createMockId('service', 3)
    ),

    code: 'SV-00003',
    name: 'Brand Development',
    description: 'Brand identity development.',
    category: 'brand_development',

    defaultPrice: {
      amount: '10000.00',
      currencyCode: 'MVR',
    },

    defaultBillingCycle: 'one_time',

    deliverables: [
      {
        name: 'Brand identity package',
        type: 'other',
        description: null,
        quantity: 1,
        period: 'one_time',
      },
    ],

    isActive: true,
    tags: ['branding'],
  },
]

export const MOCK_CLIENT_SERVICES: ClientService[] =
  MOCK_CLIENTS
    .filter((client) => client.status === 'active')
    .map((client, index) => {
      const service = MOCK_SERVICE_CATALOG[0]

      const brand = MOCK_BRANDS.find(
        (item) => item.clientId === client.id
      )

      return {
        ...createMockEntity(
          createMockId('client-service', index + 1)
        ),

        clientId: client.id,
        brandId: brand?.id ?? null,

        serviceId: service.id,
        subscriptionId: null,

        name: service.name,
        description: service.description,
        category: service.category,

        status: 'active',

        price: {
          amount: '5000.00',
          currencyCode: 'MVR',
        },

        billingCycle: 'monthly',

        startDate: '2026-11-01',
        endDate: null,

        autoRenew: true,

        deliverables: structuredClone(
          service.deliverables
        ),

        assignedTo: client.accountManagerId,

        notes: 'Demonstration service agreement.',
      }
    })
