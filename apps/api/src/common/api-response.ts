import { randomUUID } from 'node:crypto'

export function success<T>(data: T) {
  return {
    success: true as const,
    data,
    meta: {
      requestId: randomUUID(),
      timestamp: new Date().toISOString(),
    },
  }
}
