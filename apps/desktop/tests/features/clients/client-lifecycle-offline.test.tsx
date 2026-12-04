import {
  describe,
  expect,
  it,
} from 'vitest'

import {
  act,
} from '@testing-library/react'

import {
  onlineManager,
} from '@tanstack/react-query'

import {
  useClientLifecycle,
} from '@/features/clients/hooks/use-client-lifecycle'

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
    ...fixture,
    ...hook,
    activeClient: getActiveTestClient(),
    archivedClient: getArchivedTestClient(),
  }
}

function disconnect() {
  act(() => {
    onlineManager.setOnline(false)
  })
}

function reconnect() {
  act(() => {
    onlineManager.setOnline(true)
  })
}

describe('Client lifecycle offline protection', () => {
  it('reports connection errors while offline', () => {
    const { result } = setup()

    disconnect()

    expect(result.current.isOnline).toBe(false)

    expect(result.current.archiveError)
      .toContain('Connection unavailable')

    expect(result.current.restoreError)
      .toContain('Connection unavailable')
  })

  it('blocks archive submission while offline', async () => {
    const {
      result,
      activeClient,
      archive,
      service,
    } = setup()

    act(() => {
      result.current.openArchive(activeClient)
    })

    disconnect()

    await act(async () => {
      await result.current.confirmArchive({})
    })

    expect(archive).not.toHaveBeenCalled()

    expect(result.current.archiveTarget)
      .toEqual(activeClient)

    expect(result.current.isPending).toBe(false)
    expect(result.current.feedback).toBeNull()

    expect(
      (await service.getById(activeClient.id)).status
    ).toBe('active')
  })

  it('blocks restore submission while offline', async () => {
    const {
      result,
      archivedClient,
      restore,
      service,
    } = setup()

    act(() => {
      result.current.openRestore(archivedClient)
    })

    disconnect()

    await act(async () => {
      await result.current.confirmRestore({
        status: 'active',
      })
    })

    expect(restore).not.toHaveBeenCalled()

    expect(result.current.restoreTarget)
      .toEqual(archivedClient)

    expect(result.current.isPending).toBe(false)
    expect(result.current.feedback).toBeNull()

    expect(
      (await service.getById(archivedClient.id)).status
    ).toBe('archived')
  })

  it('clears connection errors after reconnecting', () => {
    const { result } = setup()

    disconnect()

    expect(result.current.archiveError)
      .not.toBeNull()

    reconnect()

    expect(result.current.isOnline).toBe(true)
    expect(result.current.archiveError).toBeNull()
    expect(result.current.restoreError).toBeNull()
  })

  it('allows archive after reconnection', async () => {
    const {
      result,
      activeClient,
      archive,
      service,
    } = setup()

    act(() => {
      result.current.openArchive(activeClient)
    })

    disconnect()

    await act(async () => {
      await result.current.confirmArchive({})
    })

    expect(archive).not.toHaveBeenCalled()

    reconnect()

    await act(async () => {
      await result.current.confirmArchive({})
    })

    expect(archive).toHaveBeenCalledTimes(1)

    expect(
      (await service.getById(activeClient.id)).status
    ).toBe('archived')

    expect(result.current.feedback?.title)
      .toBe('Client archived')
  })

  it('allows restore after reconnection', async () => {
    const {
      result,
      archivedClient,
      restore,
      service,
    } = setup()

    act(() => {
      result.current.openRestore(archivedClient)
    })

    disconnect()

    await act(async () => {
      await result.current.confirmRestore({
        status: 'active',
      })
    })

    expect(restore).not.toHaveBeenCalled()

    reconnect()

    await act(async () => {
      await result.current.confirmRestore({
        status: 'active',
      })
    })

    expect(restore).toHaveBeenCalledTimes(1)

    expect(
      (await service.getById(archivedClient.id)).status
    ).toBe('active')

    expect(result.current.feedback?.title)
      .toBe('Client restored')
  })

  it('does not automatically submit a blocked operation', async () => {
    const {
      result,
      activeClient,
      archive,
      queryClient,
    } = setup()

    act(() => {
      result.current.openArchive(activeClient)
    })

    disconnect()

    await act(async () => {
      await result.current.confirmArchive({})
    })

    reconnect()

    await act(async () => {
      await queryClient.resumePausedMutations()
    })

    expect(archive).not.toHaveBeenCalled()

    expect(result.current.archiveTarget)
      .toEqual(activeClient)
  })

  it('allows cancelling an offline archive dialog', () => {
    const {
      result,
      activeClient,
      archive,
    } = setup()

    act(() => {
      result.current.openArchive(activeClient)
    })

    disconnect()

    act(() => {
      result.current.closeArchive()
    })

    expect(result.current.archiveTarget).toBeNull()
    expect(archive).not.toHaveBeenCalled()
  })

  it('allows cancelling an offline restore dialog', () => {
    const {
      result,
      archivedClient,
      restore,
    } = setup()

    act(() => {
      result.current.openRestore(archivedClient)
    })

    disconnect()

    act(() => {
      result.current.closeRestore()
    })

    expect(result.current.restoreTarget).toBeNull()
    expect(restore).not.toHaveBeenCalled()
  })

  it('allows dismissing successful operation feedback', async () => {
    const {
      result,
      activeClient,
    } = setup()

    act(() => {
      result.current.openArchive(activeClient)
    })

    await act(async () => {
      await result.current.confirmArchive({})
    })

    expect(result.current.feedback?.type)
      .toBe('success')

    act(() => {
      result.current.dismissFeedback()
    })

    expect(result.current.feedback).toBeNull()
  })
})
