import type {
  Brand,
} from '@social-medea/shared-types'

import { MOCK_CLIENTS } from './mock-clients'

import {
  createMockId,
  createMockEntity,
} from './mock-config'

export const MOCK_BRANDS: Brand[] = MOCK_CLIENTS
  .filter((client) => client.status !== 'archived')
  .map((client, index) => {
    const number = index + 1

    return {
      ...createMockEntity(
        createMockId('brand', number)
      ),

      clientId: client.id,

      code: `BR-${String(number).padStart(5, '0')}`,

      name: client.name,
      tagline: 'Quality, creativity and trust.',

      description:
        `Demonstration brand for ${client.name}.`,

      industry: client.industry,

      status:
        client.status === 'active'
          ? 'active'
          : client.status === 'inactive'
            ? 'inactive'
            : 'draft',

      website: client.website,

      mission: null,
      vision: null,

      values: [
        'Quality',
        'Trust',
        'Customer Experience',
      ],

      visualIdentity: {
        logos: {
          primaryUrl: null,
          secondaryUrl: null,
          iconUrl: null,
          lightUrl: null,
          darkUrl: null,
        },

        primaryColor: {
          name: 'Slate',
          hex: '#334155',
        },

        secondaryColor: {
          name: 'Light Gray',
          hex: '#E2E8F0',
        },

        accentColors: [],

        typography: {
          headingFont: 'Geist',
          bodyFont: 'Geist',
          accentFont: null,
        },

        visualStyle: 'Clean and professional',
        guidelinesUrl: null,
      },

      voice: {
        tones: ['professional', 'friendly'],
        personality: ['Reliable', 'Approachable'],
        writingStyle: 'Clear and concise',
        guidelines: null,
        preferredWords: [],
        prohibitedWords: [],
        exampleMessages: [],
      },

      audiences: [
        {
          name: 'General Audience',
          description: null,
          minimumAge: 18,
          maximumAge: null,
          demographics: [],
          interests: [],
          painPoints: [],
          goals: [],
          countries: ['MV'],
          languages: ['en', 'dv'],
          locations: [],
        },
      ],

      contentGuidelines: {
        contentPillars: [
          'Brand Awareness',
          'Education',
          'Promotions',
          'Community',
        ],

        preferredTopics: [],
        prohibitedTopics: [],
        keywords: [],
        hashtags: [],
        contentLanguages: ['en'],
        callToActionExamples: [],
        additionalInstructions: null,
      },

      isPrimary: true,
      tags: ['demo'],
    }
  })
