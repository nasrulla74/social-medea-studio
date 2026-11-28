import type {
  ClientService,
} from './client-service.interface'

import {
  MockClientService,
} from './mock-client.service'

// Replace this implementation with ApiClientService
// when the backend integration is ready.

export const clientService: ClientService =
  new MockClientService()
