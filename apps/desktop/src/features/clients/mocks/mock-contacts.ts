import type {
  ClientContact,
} from '@social-medea/shared-types'

import { MOCK_CLIENTS } from './mock-clients'

import {
  createMockId,
  createMockEntity,
} from './mock-config'

export const MOCK_CONTACTS: ClientContact[] =
  MOCK_CLIENTS.map((client, index) => {
    const number = index + 1
    const archived = client.status === 'archived'

    return {
      ...createMockEntity(
        createMockId('contact', number),
        archived
      ),

      clientId: client.id,

      firstName: `Demo Contact ${number}`,
      lastName: null,

      jobTitle: 'Marketing Manager',
      department: 'Marketing',

      roles: [
        'marketing_manager',
        'content_approver',
      ],

      email: `contact${number}@example.com`,

      phone: null,
      mobile: null,
      whatsapp: null,
      viber: null,
      telegram: null,

      preferredChannel: 'email',
      languageCode: 'en',

      isPrimary: true,
      isActive: !archived,

      notes: 'Fictional demonstration contact.',
    }
  })
