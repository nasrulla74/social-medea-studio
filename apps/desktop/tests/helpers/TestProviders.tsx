import type { ReactNode } from 'react'

import {
  QueryClientProvider,
} from '@tanstack/react-query'

import type {
  QueryClient,
} from '@tanstack/react-query'

import {
  TooltipProvider,
} from '@/components/ui/tooltip'

interface TestProvidersProps {
  children: ReactNode
  queryClient: QueryClient
}

export function TestProviders({
  children,
  queryClient,
}: TestProvidersProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delay={0}>
        {children}
      </TooltipProvider>
    </QueryClientProvider>
  )
}
