export const AUTH_CONFIG = {
  issuer: 'social-medea-api',
  audience: 'social-medea-desktop',
  accessTokenSeconds: 15 * 60,
  sessionDurationMs: 30 * 24 * 60 * 60 * 1000,
  loginWindowMs: 15 * 60 * 1000,
  maxLoginAttempts: 5,
} as const

export function getAuthSecret(): string {
  const secret = process.env.AUTH_JWT_SECRET

  if (!secret || !/^[a-fA-F0-9]{64,}$/.test(secret)) {
    throw new Error(
      'AUTH_JWT_SECRET must contain at least 64 hexadecimal characters.'
    )
  }

  return secret
}
