import { QueryClient } from '@tanstack/react-query'

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 0,
        gcTime: Infinity,

        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        refetchOnMount: true,
        refetchInterval: false,

        networkMode: 'online',
      },

      mutations: {
        retry: false,
        gcTime: Infinity,
        networkMode: 'online',
      },
    },
  })
}
