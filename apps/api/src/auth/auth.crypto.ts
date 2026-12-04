import { hash, verify } from '@node-rs/argon2'
import { createHash, randomBytes } from 'node:crypto'

export function hashPassword(password: string) {
  return hash(password, {
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
    outputLen: 32,
  })
}

export async function verifyPassword(
  passwordHash: string,
  password: string
): Promise<boolean> {
  try {
    return await verify(passwordHash, password)
  } catch {
    return false
  }
}

export function createRefreshToken(): string {
  return randomBytes(48).toString('base64url')
}

export function hashToken(value: string): string {
  return createHash('sha256')
    .update(value)
    .digest('hex')
}
