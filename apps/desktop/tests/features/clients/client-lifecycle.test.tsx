import {
  describe,
  expect,
  it,
} from 'vitest'

import {
  act,
  waitFor,
} from '@testing-library/react'

import type {
  Client,
} from '@social-medea/shared-types'

import {
  useClientLifecycle,
} from '@/features/clients/hooks/use-client-lifecycle'

import {
  createClientQueryOptions,
} from '@/features/clients/hooks/client-query-options'

import {
  renderHookWithProviders,
} from '../../helpers'

import {
  getActiveTestClient,
  getArchivedTestClient,
} from './fixtures/client-fixtures'

import {
  createClientServiceFixture,
} from './fixtures/client-service-fixture'

function setup() {
  const fixture = createClientServiceFixture()

  const hook = renderHookWithProviders(
    () => useClientLifecycle()
  )

  return {
    ...hook,
    ...fixture,
    activeClient: getActiveTestClient(),
    archivedClient: getArchivedTestClient(),
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void

  const promise = new Promise<T>((done) => {
    resolve = done
  })

  return {
    promise,
    resolve,
  }
}

describe('Client lifecycle controller', () => {
  it('starts with an empty lifecycle state', () => {
    const { result } = setup()

    expect(result.current.archiveTarget).toBeNull()
    expect(result.current.restoreTarget).toBeNull()
    expect(result.current.feedback).toBeNull()
    expect(result.current.isPending).toBe(false)
    expect(result.current.archiveError).toBeNull()
    expect(result.current.restoreError).toBeNull()
  })

  it('opens archive for an active client', () => {
    const { result, activeClient } = setup()

    act(() => {
      result.current.openArchive(activeClient)
    })

    expect(result.current.archiveTarget)
      .toEqual(activeClient)
  })

  it('rejects archive for an archived client', () => {
    const { result, archivedClient } = setup()

    act(() => {
      result.current.openArchive(archivedClient)
    })

    expect(result.current.archiveTarget).toBeNull()
  })

  it('closes archive without changing data', () => {
    const {
      result,
      activeClient,
      archive,
    } = setup()

    act(() => {
      result.current.openArchive(activeClient)
    })

    act(() => {
      result.current.closeArchive()
    })

    expect(result.current.archiveTarget).toBeNull()
    expect(archive).not.toHaveBeenCalled()
  })

  it('opens restore for an archived client', () => {
    const { result, archivedClient } = setup()

    act(() => {
      result.current.openRestore(archivedClient)
    })

    expect(result.current.restoreTarget)
      .toEqual(archivedClient)
  })

  it('rejects restore for an active client', () => {
    const { result, activeClient } = setup()

    act(() => {
      result.current.openRestore(activeClient)
    })

    expect(result.current.restoreTarget).toBeNull()
  })

  it('closes restore without changing data', () => {
    const {
      result,
      archivedClient,
      restore,
    } = setup()

    act(() => {
      result.current.openRestore(archivedClient)
    })

    act(() => {
      result.current.closeRestore()
    })

    expect(result.current.restoreTarget).toBeNull()
    expect(restore).not.toHaveBeenCalled()
  })

  it('allows only one lifecycle dialog at a time', () => {
    const {
      result,
      activeClient,
      archivedClient,
    } = setup()

    act(() => {
      result.current.openArchive(activeClient)
    })

    act(() => {
      result.current.openRestore(archivedClient)
    })

    expect(result.current.archiveTarget).toBeNull()

    expect(result.current.restoreTarget)
      .toEqual(archivedClient)

    act(() => {
      result.current.openArchive(activeClient)
    })

    expect(result.current.restoreTarget).toBeNull()

    expect(result.current.archiveTarget)
      .toEqual(activeClient)
  })

  it('ignores confirmation without a selected client', async () => {
    const {
      result,
      archive,
      restore,
    } = setup()

    await act(async () => {
      await result.current.confirmArchive({})

      await result.current.confirmRestore({
        status: 'active',
      })
    })

    expect(archive).not.toHaveBeenCalled()
    expect(restore).not.toHaveBeenCalled()
  })

  it('executes an archive mutation', async () => {
    const {
      result,
      activeClient,
      archive,
      service,
    } = setup()

    act(() => {
      result.current.openArchive(activeClient)
    })

    await act(async () => {
      await result.current.confirmArchive({
        reason: 'Contract completed',
      })
    })

    expect(archive).toHaveBeenCalledTimes(1)

    expect(archive).toHaveBeenCalledWith(
      activeClient.id,
      { reason: 'Contract completed' }
    )

    const client = await service.getById(
      activeClient.id
    )

    expect(client.status).toBe('archived')
    expect(client.archivedAt).not.toBeNull()
    expect(result.current.archiveTarget).toBeNull()

    expect(result.current.feedback?.title)
      .toBe('Client archived')
  })

  it('executes a restore mutation', async () => {
    const {
      result,
      archivedClient,
      restore,
      service,
    } = setup()

    act(() => {
      result.current.openRestore(archivedClient)
    })

    await act(async () => {
      await result.current.confirmRestore({
        status: 'active',
        reason: 'Contract renewed',
      })
    })

    expect(restore).toHaveBeenCalledTimes(1)

    expect(restore).toHaveBeenCalledWith(
      archivedClient.id,
      {
        status: 'active',
        reason: 'Contract renewed',
      }
    )

    const client = await service.getById(
      archivedClient.id
    )

    expect(client.status).toBe('active')
    expect(client.archivedAt).toBeNull()
    expect(client.archivedBy).toBeNull()
    expect(result.current.restoreTarget).toBeNull()

    expect(result.current.feedback?.title)
      .toBe('Client restored')
  })

  it('preserves archive errors and allows retry', async () => {
    const {
      result,
      activeClient,
      archive,
      service,
    } = setup()

    archive.mockRejectedValueOnce(
      new Error('Temporary archive failure')
    )

    act(() => {
      result.current.openArchive(activeClient)
    })

    await act(async () => {
      await result.current.confirmArchive({})
    })

    await waitFor(() => {
      expect(result.current.archiveError)
        .toBe('Temporary archive failure')
    })

    expect(result.current.archiveTarget)
      .toEqual(activeClient)

    expect(result.current.feedback).toBeNull()

    expect(
      (await service.getById(activeClient.id)).status
    ).toBe('active')

    await act(async () => {
      await result.current.confirmArchive({})
    })

    expect(archive).toHaveBeenCalledTimes(2)
    expect(result.current.archiveTarget).toBeNull()
    expect(result.current.archiveError).toBeNull()

    expect(
      (await service.getById(activeClient.id)).status
    ).toBe('archived')
  })

  it('preserves restore errors and allows retry', async () => {
    const {
      result,
      archivedClient,
      restore,
      service,
    } = setup()

    restore.mockRejectedValueOnce(
      new Error('Temporary restore failure')
    )

    act(() => {
      result.current.openRestore(archivedClient)
    })

    await act(async () => {
      await result.current.confirmRestore({
        status: 'active',
      })
    })

    await waitFor(() => {
      expect(result.current.restoreError)
        .toBe('Temporary restore failure')
    })

    expect(result.current.restoreTarget)
      .toEqual(archivedClient)

    expect(result.current.feedback).toBeNull()

    expect(
      (await service.getById(archivedClient.id)).status
    ).toBe('archived')

    await act(async () => {
      await result.current.confirmRestore({
        status: 'active',
      })
    })

    expect(restore).toHaveBeenCalledTimes(2)
    expect(result.current.restoreTarget).toBeNull()
    expect(result.current.restoreError).toBeNull()

    expect(
      (await service.getById(archivedClient.id)).status
    ).toBe('active')
  })

  it('clears mutation errors when cancelling', async () => {
    const {
      result,
      activeClient,
      archive,
    } = setup()

    archive.mockRejectedValueOnce(
      new Error('Archive failed')
    )

    act(() => {
      result.current.openArchive(activeClient)
    })

    await act(async () => {
      await result.current.confirmArchive({})
    })

    await waitFor(() => {
      expect(result.current.archiveError)
        .toBe('Archive failed')
    })

    act(() => {
      result.current.closeArchive()
    })

    expect(result.current.archiveTarget).toBeNull()
    expect(result.current.archiveError).toBeNull()
  })

  it('prevents duplicate archive submissions', async () => {
    const {
      result,
      activeClient,
      archive,
      service,
    } = setup()

    const pending = deferred<Client>()

    archive.mockImplementationOnce(
      () => pending.promise
    )

    act(() => {
      result.current.openArchive(activeClient)
    })

    let first!: Promise<void>
    let second!: Promise<void>

    try {
      act(() => {
        first = result.current.confirmArchive({})
        second = result.current.confirmArchive({})
      })

      await waitFor(() => {
        expect(archive).toHaveBeenCalledTimes(1)
        expect(result.current.isArchiving).toBe(true)
      })
    } finally {
      const client = await service.archive(
        activeClient.id
      )

      await act(async () => {
        pending.resolve(client)
        await Promise.all([first, second])
      })
    }

    expect(archive).toHaveBeenCalledTimes(1)
    expect(result.current.isPending).toBe(false)
  })

  it('prevents duplicate restore submissions', async () => {
    const {
      result,
      archivedClient,
      restore,
      service,
    } = setup()

    const pending = deferred<Client>()

    restore.mockImplementationOnce(
      () => pending.promise
    )

    act(() => {
      result.current.openRestore(archivedClient)
    })

    let first!: Promise<void>
    let second!: Promise<void>

    try {
      act(() => {
        first = result.current.confirmRestore({
          status: 'active',
        })

        second = result.current.confirmRestore({
          status: 'active',
        })
      })

      await waitFor(() => {
        expect(restore).toHaveBeenCalledTimes(1)
        expect(result.current.isRestoring).toBe(true)
      })
    } finally {
      const client = await service.restore(
        archivedClient.id,
        { status: 'active' }
      )

      await act(async () => {
        pending.resolve(client)
        await Promise.all([first, second])
      })
    }

    expect(restore).toHaveBeenCalledTimes(1)
    expect(result.current.isPending).toBe(false)
  })

  it('prevents closing or switching during a mutation', async () => {
    const {
      result,
      activeClient,
      archivedClient,
      archive,
      service,
    } = setup()

    const pending = deferred<Client>()

    archive.mockImplementationOnce(
      () => pending.promise
    )

    act(() => {
      result.current.openArchive(activeClient)
    })

    let operation!: Promise<void>

    try {
      act(() => {
        operation = result.current.confirmArchive({})
      })

      await waitFor(() => {
        expect(result.current.isPending).toBe(true)
      })

      act(() => {
        result.current.closeArchive()
        result.current.openRestore(archivedClient)
      })

      expect(result.current.archiveTarget)
        .toEqual(activeClient)

      expect(result.current.restoreTarget).toBeNull()
    } finally {
      const client = await service.archive(
        activeClient.id
      )

      await act(async () => {
        pending.resolve(client)
        await operation
      })
    }

    expect(result.current.archiveTarget).toBeNull()
    expect(result.current.isPending).toBe(false)
  })

  it('invalidates affected caches after archive', async () => {
    const {
      result,
      activeClient,
      service,
      queryClient,
    } = setup()

    const queries = createClientQueryOptions(service)

    const options = [
      queries.list(),
      queries.statistics(),
      queries.detail(activeClient.id),
      queries.overview(activeClient.id),
    ] as const

    await queryClient.fetchQuery(options[0])
    await queryClient.fetchQuery(options[1])
    await queryClient.fetchQuery(options[2])
    await queryClient.fetchQuery(options[3])

    for (const option of options) {
      expect(
        queryClient.getQueryState(option.queryKey)
          ?.isInvalidated
      ).toBe(false)
    }

    act(() => {
      result.current.openArchive(activeClient)
    })

    await act(async () => {
      await result.current.confirmArchive({})
    })

    for (const option of options) {
      expect(
        queryClient.getQueryState(option.queryKey)
          ?.isInvalidated
      ).toBe(true)
    }
  })

  it('invalidates affected caches after restore', async () => {
    const {
      result,
      archivedClient,
      service,
      queryClient,
    } = setup()

    const queries = createClientQueryOptions(service)

    const options = [
      queries.list(),
      queries.statistics(),
      queries.detail(archivedClient.id),
      queries.overview(archivedClient.id),
    ] as const

    await queryClient.fetchQuery(options[0])
    await queryClient.fetchQuery(options[1])
    await queryClient.fetchQuery(options[2])
    await queryClient.fetchQuery(options[3])

    act(() => {
      result.current.openRestore(archivedClient)
    })

    await act(async () => {
      await result.current.confirmRestore({
        status: 'active',
      })
    })

    for (const option of options) {
      expect(
        queryClient.getQueryState(option.queryKey)
          ?.isInvalidated
      ).toBe(true)
    }
  })

  it('preserves unrelated client detail caches', async () => {
    const {
      result,
      activeClient,
      archivedClient,
      service,
      queryClient,
    } = setup()

    const queries = createClientQueryOptions(service)

    const unrelated = queries.detail(
      archivedClient.id
    )

    await queryClient.fetchQuery(unrelated)

    act(() => {
      result.current.openArchive(activeClient)
    })

    await act(async () => {
      await result.current.confirmArchive({})
    })

    expect(
      queryClient.getQueryState(unrelated.queryKey)
        ?.isInvalidated
    ).toBe(false)
  })

  it('does not invalidate caches after failure', async () => {
    const {
      result,
      activeClient,
      archive,
      service,
      queryClient,
    } = setup()

    const queries = createClientQueryOptions(service)

    const options = queries.list()

    await queryClient.fetchQuery(options)

    archive.mockRejectedValueOnce(
      new Error('Service unavailable')
    )

    act(() => {
      result.current.openArchive(activeClient)
    })

    await act(async () => {
      await result.current.confirmArchive({})
    })

    expect(
      queryClient.getQueryState(options.queryKey)
        ?.isInvalidated
    ).toBe(false)
  })

  it('preserves associated records during archive and restore', async () => {
    const {
      result,
      activeClient,
      service,
    } = setup()

    const before = await service.getOverview(
      activeClient.id
    )

    act(() => {
      result.current.openArchive(activeClient)
    })

    await act(async () => {
      await result.current.confirmArchive({})
    })

    const archived = await service.getOverview(
      activeClient.id
    )

    expect(archived.counts).toEqual(before.counts)

    const directory = await service.list({
      includeArchived: true,
      statuses: ['archived'],
      pageSize: 100,
    })

    const target = directory.items.find(
      (client) => client.id === activeClient.id
    )

    if (!target) {
      throw new Error('Archived client not found')
    }

    act(() => {
      result.current.openRestore(target)
    })

    await act(async () => {
      await result.current.confirmRestore({
        status: 'active',
      })
    })

    const restored = await service.getOverview(
      activeClient.id
    )

    expect(restored.counts).toEqual(before.counts)

    expect(restored.primaryContact)
      .toEqual(before.primaryContact)

    expect(restored.primaryBrand)
      .toEqual(before.primaryBrand)

    expect(restored.recentSocialAccounts)
      .toEqual(before.recentSocialAccounts)

    expect(restored.activeServices)
      .toEqual(before.activeServices)
  })
})
