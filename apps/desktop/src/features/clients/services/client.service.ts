import type { ClientService } from './client-service.interface'

import { MockClientService } from './mock-client.service'
import { ApiClientService } from './api-client.service'

import {
  CLIENT_DATA_MODE,
} from '@/config/api'

export const clientService: ClientService =
  CLIENT_DATA_MODE === 'api'
    ? new ApiClientService()
    : new MockClientService()
