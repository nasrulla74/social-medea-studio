import type {
  Client,
  ClientIndustry,
  ClientStatus,
  ClientType,
} from '@social-medea/shared-types'

import {
  MOCK_ACCOUNT_MANAGERS,
  MOCK_REGIONAL_DEFAULTS,
  createMockId,
  createMockEntity,
} from './mock-config'

interface MockClientSeed {
  name: string
  industry: ClientIndustry
  status: ClientStatus
  type?: ClientType
  city: string
}

const seeds: MockClientSeed[] = [
  { name: 'Ocean Pearl Resort', industry: 'hospitality', status: 'active', city: 'Maafushi' },
  { name: 'Blue Horizon Travels', industry: 'travel_tourism', status: 'active', city: 'Male' },
  { name: 'Coral Bay Cafe', industry: 'food_beverage', status: 'active', city: 'Hulhumale' },
  { name: 'Island Fresh Market', industry: 'retail', status: 'active', city: 'Male' },
  { name: 'Palm Wellness Studio', industry: 'beauty_wellness', status: 'active', city: 'Hulhumale' },
  { name: 'Lagoon Properties', industry: 'real_estate', status: 'active', city: 'Male' },
  { name: 'Reef Digital Solutions', industry: 'technology', status: 'active', city: 'Male' },
  { name: 'Sunrise Medical Centre', industry: 'healthcare', status: 'active', city: 'Hulhumale' },
  { name: 'Atoll Learning Academy', industry: 'education', status: 'active', city: 'Male' },
  { name: 'Wave Fitness Club', industry: 'sports_fitness', status: 'active', city: 'Hulhumale' },
  { name: 'Azure Marine Services', industry: 'marine_fisheries', status: 'active', city: 'Male' },
  { name: 'Sandstone Construction', industry: 'construction', status: 'active', city: 'Male' },
  { name: 'Coconut Creative Studio', industry: 'media_entertainment', status: 'active', city: 'Male' },
  { name: 'Harbour Logistics', industry: 'transport_logistics', status: 'active', city: 'Male' },
  { name: 'Tropical Online Store', industry: 'ecommerce', status: 'active', city: 'Hulhumale' },
  { name: 'Seabreeze Guesthouse', industry: 'hospitality', status: 'active', city: 'Thulusdhoo' },
  { name: 'Island Business Advisory', industry: 'professional_services', status: 'active', city: 'Male' },
  { name: 'Coral Finance Solutions', industry: 'financial_services', status: 'active', city: 'Male' },

  { name: 'Golden Sands Retreat', industry: 'hospitality', status: 'onboarding', city: 'Dhiffushi' },
  { name: 'Atoll Adventure Tours', industry: 'travel_tourism', status: 'onboarding', city: 'Maafushi' },
  { name: 'Mint Leaf Restaurant', industry: 'food_beverage', status: 'onboarding', city: 'Male' },
  { name: 'Pearl Fashion House', industry: 'retail', status: 'onboarding', city: 'Hulhumale' },

  { name: 'Ocean Conservation Foundation', industry: 'nonprofit', status: 'lead', type: 'nonprofit', city: 'Male' },
  { name: 'Island Lifestyle Creator', industry: 'media_entertainment', status: 'lead', type: 'individual', city: 'Male' },

  { name: 'Silver Palm Spa', industry: 'beauty_wellness', status: 'on_hold', city: 'Hulhumale' },
  { name: 'Lagoon Diving Centre', industry: 'travel_tourism', status: 'on_hold', city: 'Maafushi' },

  { name: 'Coastal Furniture Works', industry: 'manufacturing', status: 'inactive', city: 'Male' },

  { name: 'Old Harbour Cafe', industry: 'food_beverage', status: 'archived', city: 'Male' },
  { name: 'Island Classic Boutique', industry: 'retail', status: 'archived', city: 'Male' },
  { name: 'Sunset Holiday Services', industry: 'travel_tourism', status: 'archived', city: 'Maafushi' },
]

export const MOCK_CLIENTS: Client[] = seeds.map(
  (seed, index) => {
    const number = index + 1
    const archived = seed.status === 'archived'

    return {
      ...createMockEntity(
        createMockId('client', number),
        archived
      ),

      ...MOCK_REGIONAL_DEFAULTS,

      code: `CL-${String(number).padStart(5, '0')}`,

      name: seed.name,
      legalName: null,
      logoUrl: null,

      type: seed.type ?? 'business',
      industry: seed.industry,
      status: seed.status,

      registrationNumber: null,
      taxNumber: null,

      description:
        `Fictional demonstration client: ${seed.name}.`,

      email: `client${number}@example.com`,
      phone: null,
      website: `https://client${number}.example.com`,

      address: {
        addressLine1: null,
        addressLine2: null,
        city: seed.city,
        state: null,
        postalCode: null,
        countryCode: 'MV',
      },

      accountManagerId:
        MOCK_ACCOUNT_MANAGERS[
          index % MOCK_ACCOUNT_MANAGERS.length
        ].id,

      onboardingDate:
        seed.status === 'lead' ? null : '2026-11-01',

      tags: [
        seed.industry,
        ...(index % 3 === 0 ? ['priority'] : []),
      ],
    }
  }
)
