import type {
  ReactElement,
  ReactNode,
} from 'react'

import {
  render,
  renderHook,
} from '@testing-library/react'

import type {
  RenderOptions,
  RenderHookOptions,
} from '@testing-library/react'

import type {
  QueryClient,
} from '@tanstack/react-query'

import userEvent from '@testing-library/user-event'

import {
  afterEach,
} from 'vitest'

import {
  createTestQueryClient,
} from './create-test-query-client'

import {
  TestProviders,
} from './TestProviders'

const activeQueryClients = new Set<QueryClient>()

afterEach(async () => {
  for (const queryClient of activeQueryClients) {
    await queryClient.cancelQueries()
    queryClient.clear()
  }

  activeQueryClients.clear()
})

interface ProviderOptions {
  queryClient?: QueryClient
}

type ComponentRenderOptions =
  Omit<RenderOptions, 'wrapper'> &
  ProviderOptions

type HookRenderOptions<Props> =
  Omit<RenderHookOptions<Props>, 'wrapper'> &
  ProviderOptions

function createWrapper(
  queryClient: QueryClient
) {
  activeQueryClients.add(queryClient)

  return function Wrapper({
    children,
  }: {
    children: ReactNode
  }) {
    return (
      <TestProviders queryClient={queryClient}>
        {children}
      </TestProviders>
    )
  }
}

export function renderWithProviders(
  ui: ReactElement,
  options: ComponentRenderOptions = {}
) {
  const {
    queryClient = createTestQueryClient(),
    ...renderOptions
  } = options

  const user = userEvent.setup()

  const result = render(ui, {
    ...renderOptions,
    wrapper: createWrapper(queryClient),
  })

  return {
    ...result,
    queryClient,
    user,
  }
}

export function renderHookWithProviders<
  Result,
  Props = void,
>(
  callback: (props: Props) => Result,
  options: HookRenderOptions<Props> = {}
) {
  const {
    queryClient = createTestQueryClient(),
    ...renderOptions
  } = options

  const result = renderHook(callback, {
    ...renderOptions,
    wrapper: createWrapper(queryClient),
  })

  return {
    ...result,
    queryClient,
  }
}
