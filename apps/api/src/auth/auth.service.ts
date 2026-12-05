import {
  Injectable,
  Inject,
  UnauthorizedException,
} from '@nestjs/common'

import { JwtService } from '@nestjs/jwt'
import { randomBytes } from 'node:crypto'

import { DatabaseService } from '../database/database.service'
import { validate } from '../common/validation/validate'

import { AUTH_CONFIG } from './auth.config'
import { loginSchema, refreshSchema } from './auth.schema'
import { LoginAttemptService } from './login-attempt.service'

import {
  hashPassword,
  verifyPassword,
  createRefreshToken,
  hashToken,
} from './auth.crypto'

interface AccessClaims {
  sub: string
  sid: string
  typ: 'access'
}

function unauthorized(): never {
  throw new UnauthorizedException({
    code: 'UNAUTHENTICATED',
    message: 'Invalid credentials or expired session.',
  })
}

@Injectable()
export class AuthService {
  private readonly dummyHash = hashPassword(
    randomBytes(32).toString('hex')
  )

  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,

    @Inject(JwtService)
    private readonly jwt: JwtService,

    @Inject(LoginAttemptService)
    private readonly attempts: LoginAttemptService
  ) {}

  private async issueTokens(
    userId: string,
    sessionId: string,
    refreshToken: string
  ) {
    const accessToken = await this.jwt.signAsync({
      sub: userId,
      sid: sessionId,
      typ: 'access',
    })

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer' as const,
      expiresIn: AUTH_CONFIG.accessTokenSeconds,
    }
  }

  async profile(userId: string) {
    const user = await this.database.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        isActive: true,
        memberships: {
          where: {
            isActive: true,
            workspace: { isActive: true },
          },
          select: {
            role: true,
            workspace: {
              select: {
                id: true,
                name: true,
                slug: true,
                currencyCode: true,
                timezone: true,
                languageCode: true,
              },
            },
          },
        },
      },
    })

    if (!user || !user.isActive) {
      unauthorized()
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      avatarUrl: user.avatarUrl,
      workspaces: user.memberships.map(item => ({
        ...item.workspace,
        role: item.role,
      })),
    }
  }

  async login(input: unknown, address: string) {
    const request = validate(loginSchema, input)

    await this.attempts.consume(
      request.email,
      address
    )

    const user = await this.database.user.findUnique({
      where: { email: request.email },
    })

    const passwordHash =
      user?.passwordHash ?? await this.dummyHash

    const valid = await verifyPassword(
      passwordHash,
      request.password
    )

    if (
      !valid ||
      !user ||
      !user.passwordHash ||
      !user.isActive
    ) {
      unauthorized()
    }

    const profile = await this.profile(user.id)

    const refreshToken = createRefreshToken()

    const session = await this.database.$transaction(
      async tx => {
        await tx.$queryRaw`
          SELECT id FROM users
          WHERE id = ${user.id}
          FOR UPDATE
        `

        const current = await tx.user.findUnique({
          where: { id: user.id },
          select: {
            passwordHash: true,
            isActive: true,
          },
        })

        if (
          !current ||
          !current.isActive ||
          current.passwordHash !== user.passwordHash
        ) {
          unauthorized()
        }

        return tx.authSession.create({
          data: {
            userId: user.id,
            refreshTokenHash: hashToken(refreshToken),
            deviceName: request.deviceName ?? null,
            expiresAt: new Date(
              Date.now() + AUTH_CONFIG.sessionDurationMs
            ),
          },
        })
      }
    )

    return {
      ...await this.issueTokens(
        user.id,
        session.id,
        refreshToken
      ),
      user: profile,
    }
  }

  async refresh(input: unknown) {
    const request = validate(refreshSchema, input)

    const currentHash = hashToken(request.refreshToken)
    const nextToken = createRefreshToken()
    const nextHash = hashToken(nextToken)

    const session = await this.database.$transaction(
      async tx => {
        const current = await tx.authSession.findUnique({
          where: { refreshTokenHash: currentHash },
          include: {
            user: {
              select: { isActive: true },
            },
          },
        })

        const now = new Date()

        if (
          !current ||
          current.revokedAt ||
          current.expiresAt <= now ||
          !current.user.isActive
        ) {
          unauthorized()
        }

        const result = await tx.authSession.updateMany({
          where: {
            id: current.id,
            refreshTokenHash: currentHash,
            revokedAt: null,
            expiresAt: { gt: now },
          },
          data: {
            refreshTokenHash: nextHash,
            lastUsedAt: now,
          },
        })

        if (result.count !== 1) {
          unauthorized()
        }

        return current
      }
    )

    return this.issueTokens(
      session.userId,
      session.id,
      nextToken
    )
  }

  async authenticate(
    authorization: unknown
  ): Promise<AccessClaims> {
    if (
      typeof authorization !== 'string' ||
      !authorization.startsWith('Bearer ')
    ) {
      unauthorized()
    }

    let claims: AccessClaims

    try {
      claims = await this.jwt.verifyAsync<AccessClaims>(
        authorization.slice(7)
      )
    } catch {
      unauthorized()
    }

    if (
      claims.typ !== 'access' ||
      typeof claims.sub !== 'string' ||
      typeof claims.sid !== 'string'
    ) {
      unauthorized()
    }

    const session = await this.database.authSession.findFirst({
      where: {
        id: claims.sid,
        userId: claims.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { isActive: true },
      },
      select: { id: true },
    })

    if (!session) {
      unauthorized()
    }

    return claims
  }

  async logout(authorization: unknown) {
    const claims = await this.authenticate(authorization)

    await this.database.authSession.updateMany({
      where: {
        id: claims.sid,
        userId: claims.sub,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    })

    return { loggedOut: true }
  }

  async logoutAll(authorization: unknown) {
    const claims = await this.authenticate(authorization)

    await this.database.authSession.updateMany({
      where: {
        userId: claims.sub,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    })

    return { loggedOut: true }
  }
}
