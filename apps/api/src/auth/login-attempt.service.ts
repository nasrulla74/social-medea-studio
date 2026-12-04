import {
  Injectable,
  Inject,
  HttpException,
} from '@nestjs/common'

import { DatabaseService } from '../database/database.service'
import { AUTH_CONFIG } from './auth.config'
import { hashToken } from './auth.crypto'

@Injectable()
export class LoginAttemptService {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService
  ) {}

  async consume(email: string, address: string): Promise<void> {
    const keys = [
      {
        key: hashToken(`email:${email}`),
        limit: AUTH_CONFIG.maxLoginAttempts,
      },
      {
        key: hashToken(`address:${address}`),
        limit: 30,
      },
    ]

    const allowed = await this.database.$transaction(
      async tx => {
        const now = new Date()

        for (const item of keys) {
          await tx.authLoginAttempt.upsert({
            where: { key: item.key },
            update: {},
            create: { key: item.key },
          })

          await tx.$queryRaw`
            SELECT key FROM auth_login_attempts
            WHERE key = ${item.key}
            FOR UPDATE
          `

          const record =
            await tx.authLoginAttempt.findUniqueOrThrow({
              where: { key: item.key },
            })

          if (
            record.blockedUntil &&
            record.blockedUntil > now
          ) {
            return false
          }

          const expired =
            now.getTime() -
            record.windowStart.getTime() >=
            AUTH_CONFIG.loginWindowMs

          const count = expired
            ? 1
            : record.attemptCount + 1

          const blocked = count > item.limit

          await tx.authLoginAttempt.update({
            where: { key: item.key },
            data: {
              attemptCount: count,
              windowStart: expired
                ? now
                : record.windowStart,
              blockedUntil: blocked
                ? new Date(
                    now.getTime() +
                    AUTH_CONFIG.loginWindowMs
                  )
                : null,
            },
          })

          if (blocked) {
            return false
          }
        }

        return true
      }
    )

    if (!allowed) {
      throw new HttpException({
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many login attempts. Try again later.',
      }, 429)
    }
  }
}
