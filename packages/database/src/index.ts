import { PrismaClient } from '@prisma/client'

export { PrismaClient }
export * from '@prisma/client'

export function createDatabaseClient(
  databaseUrl?: string
): PrismaClient {
  return new PrismaClient({
    ...(databaseUrl
      ? {
          datasources: {
            db: {
              url: databaseUrl,
            },
          },
        }
      : {}),
    log: ['warn', 'error'],
  })
}
