import {
  QueryClient,
} from '@tanstack/react-query'

import {
  QUERY_CONFIG,
  shouldRetryQuery,
  getQueryRetryDelay,
} from './query-config'

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_CONFIG.staleTime,

        gcTime: QUERY_CONFIG.gcTime,

        retry: shouldRetryQuery,

        retryDelay: getQueryRetryDelay,

        refetchOnWindowFocus: false,

        refetchOnReconnect: true,

        refetchOnMount: true,

        refetchInterval: false,

        networkMode: 'online',
      },

      mutations: {
        retry: false,

        networkMode: 'online',
      },
    },
  })
}

export const queryClient = createQueryClient()
