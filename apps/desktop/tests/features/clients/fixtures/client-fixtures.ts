import type {
  ClientDirectoryItem,
  ClientStatus,
} from '@social-medea/shared-types'

import {
  MOCK_CLIENT_DIRECTORY,
} from '@/features/clients/mocks'

export function getTestClient(
  status: ClientStatus = 'active'
): ClientDirectoryItem {
  const client = MOCK_CLIENT_DIRECTORY.find(
    (item) => item.status === status
  )

  if (!client) {
    throw new Error(
      `No test client found for status: ${status}`
    )
  }

  return structuredClone(client)
}

export function getActiveTestClient() {
  return getTestClient('active')
}

export function getArchivedTestClient() {
  return getTestClient('archived')
}
