import type { ClientService } from './client-service.interface'

import { MockClientService } from './mock-client.service'
import { ApiClientService } from './api-client.service'

import {
  API_BASE_URL,
  CLIENT_DATA_MODE,
} from '@/config/api'

export const clientService: ClientService =
  CLIENT_DATA_MODE === 'api'
    ? new ApiClientService(API_BASE_URL)
    : new MockClientService()
