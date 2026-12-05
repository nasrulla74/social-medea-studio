import 'dotenv/config'

import { PrismaClient } from '@social-medea/database'

const database = new PrismaClient()

async function main() {
  const now = new Date()

  const retentionCutoff = new Date(
    now.getTime() - 7 * 24 * 60 * 60 * 1000
  )

  const result = await database.$transaction(async tx => {
    const sessions = await tx.authSession.deleteMany({
      where: {
        OR: [
          {
            expiresAt: {
              lt: retentionCutoff,
            },
          },
          {
            revokedAt: {
              lt: retentionCutoff,
            },
          },
        ],
      },
    })

    const attempts = await tx.authLoginAttempt.deleteMany({
      where: {
        updatedAt: {
          lt: retentionCutoff,
        },
        OR: [
          { blockedUntil: null },
          {
            blockedUntil: {
              lt: now,
            },
          },
        ],
      },
    })

    return {
      sessions: sessions.count,
      attempts: attempts.count,
    }
  })

  console.log('Authentication maintenance completed.')
  console.log('Old sessions removed:', result.sessions)
  console.log('Old login attempts removed:', result.attempts)
}

main()
  .catch(() => {
    console.error('Authentication maintenance failed.')
    process.exitCode = 1
  })
  .finally(() => database.$disconnect())
