import {
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  screen,
  waitFor,
} from '@testing-library/react'

import {
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import {
  Plus,
} from 'lucide-react'

import {
  IconButton,
} from '@/components/common/IconButton'

import {
  createTestQueryClient,
  renderWithProviders,
  renderHookWithProviders,
} from './index'

function QueryClientProbe() {
  const queryClient = useQueryClient()

  const value = queryClient.getQueryData<string>([
    'test-value',
  ])

  return (
    <div role="status">
      {value ?? 'No cached data'}
    </div>
  )
}

describe('Reusable test providers', () => {
  it('creates independent QueryClient instances', () => {
    const first = createTestQueryClient()
    const second = createTestQueryClient()

    expect(first).not.toBe(second)

    first.clear()
    second.clear()
  })

  it('disables automatic query retries', () => {
    const client = createTestQueryClient()

    expect(
      client.getDefaultOptions().queries?.retry
    ).toBe(false)

    client.clear()
  })

  it('disables automatic mutation retries', () => {
    const client = createTestQueryClient()

    expect(
      client.getDefaultOptions().mutations?.retry
    ).toBe(false)

    client.clear()
  })

  it('provides QueryClient context to components', () => {
    renderWithProviders(<QueryClientProbe />)

    expect(
      screen.getByRole('status')
    ).toHaveTextContent('No cached data')
  })

  it('supports a supplied QueryClient', () => {
    const client = createTestQueryClient()

    client.setQueryData(
      ['test-value'],
      'Cached client data'
    )

    const result = renderWithProviders(
      <QueryClientProbe />,
      { queryClient: client }
    )

    expect(result.queryClient).toBe(client)

    expect(
      screen.getByRole('status')
    ).toHaveTextContent('Cached client data')
  })

  it('isolates cached data between renders', () => {
    const first = renderWithProviders(
      <QueryClientProbe />
    )

    first.queryClient.setQueryData(
      ['test-value'],
      'First cache'
    )

    const second = renderWithProviders(
      <QueryClientProbe />
    )

    expect(
      second.queryClient.getQueryData(['test-value'])
    ).toBeUndefined()
  })

  it('provides QueryClient context to hooks', () => {
    const { result, queryClient } =
      renderHookWithProviders(() => useQueryClient())

    expect(result.current).toBe(queryClient)
  })

  it('supports asynchronous query hooks', async () => {
    const queryFn = vi.fn(async () => ({
      name: 'Ocean Pearl Resort',
    }))

    const { result } = renderHookWithProviders(
      () =>
        useQuery({
          queryKey: ['test-client'],
          queryFn,
        })
    )

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })

    expect(result.current.data).toEqual({
      name: 'Ocean Pearl Resort',
    })

    expect(queryFn).toHaveBeenCalledTimes(1)
  })

  it('provides Tooltip context to application buttons', () => {
    renderWithProviders(
      <IconButton
        icon={Plus}
        label="Add client"
      />
    )

    expect(
      screen.getByRole('button', {
        name: 'Add client',
      })
    ).toBeInTheDocument()
  })

  it('supports application button interactions', async () => {
    const onClick = vi.fn()

    const { user } = renderWithProviders(
      <IconButton
        icon={Plus}
        label="Add client"
        onClick={onClick}
      />
    )

    await user.click(
      screen.getByRole('button', {
        name: 'Add client',
      })
    )

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('respects disabled application buttons', async () => {
    const onClick = vi.fn()

    const { user } = renderWithProviders(
      <IconButton
        icon={Plus}
        label="Add client"
        disabled
        onClick={onClick}
      />
    )

    const button = screen.getByRole('button', {
      name: 'Add client',
    })

    expect(button).toBeDisabled()

    await user.click(button)

    expect(onClick).not.toHaveBeenCalled()
  })

  it('supports hook rerendering with new props', () => {
    const { result, rerender } =
      renderHookWithProviders(
        ({ name }: { name: string }) => name,
        {
          initialProps: {
            name: 'First client',
          },
        }
      )

    expect(result.current).toBe('First client')

    rerender({
      name: 'Second client',
    })

    expect(result.current).toBe('Second client')
  })
})
