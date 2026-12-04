import { vi } from 'vitest'

import {
  clientService,
} from '@/features/clients/services'

import {
  MockClientService,
} from '@/features/clients/services/mock-client.service'

export function createClientServiceFixture() {
  const service = new MockClientService()

  const archive = vi
    .spyOn(clientService, 'archive')
    .mockImplementation(
      service.archive.bind(service)
    )

  const restore = vi
    .spyOn(clientService, 'restore')
    .mockImplementation(
      service.restore.bind(service)
    )

  const list = vi
    .spyOn(clientService, 'list')
    .mockImplementation(
      service.list.bind(service)
    )

  const getById = vi
    .spyOn(clientService, 'getById')
    .mockImplementation(
      service.getById.bind(service)
    )

  const getStatistics = vi
    .spyOn(clientService, 'getStatistics')
    .mockImplementation(
      service.getStatistics.bind(service)
    )

  const getOverview = vi
    .spyOn(clientService, 'getOverview')
    .mockImplementation(
      service.getOverview.bind(service)
    )

  return {
    service,
    archive,
    restore,
    list,
    getById,
    getStatistics,
    getOverview,
  }
}
