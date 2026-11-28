export const QUERY_CONFIG = {
  staleTime: 60 * 1000,

  gcTime: 10 * 60 * 1000,

  maxRetries: 2,

  initialRetryDelay: 1000,

  maxRetryDelay: 30000,
} as const

const NON_RETRYABLE_ERROR_CODES = new Set([
  'VALIDATION_ERROR',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'INVALID_STATUS_TRANSITION',
  'RESOURCE_ARCHIVED',
])

export function shouldRetryQuery(
  failureCount: number,
  error: unknown
): boolean {
  if (failureCount >= QUERY_CONFIG.maxRetries) {
    return false
  }

  if (error instanceof Error) {
    if (error.name === 'AbortError') {
      return false
    }

    if (
      'code' in error &&
      typeof error.code === 'string' &&
      NON_RETRYABLE_ERROR_CODES.has(error.code)
    ) {
      return false
    }
  }

  return true
}

export function getQueryRetryDelay(
  attemptIndex: number
): number {
  return Math.min(
    QUERY_CONFIG.initialRetryDelay *
      2 ** attemptIndex,

    QUERY_CONFIG.maxRetryDelay
  )
}
