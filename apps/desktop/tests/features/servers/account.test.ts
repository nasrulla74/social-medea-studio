import { expect, it } from 'vitest'
import { operation, management } from '../../../src/features/auth/account'

it('restricts recovery and invitation inputs to a single validated operation', () => {
  const reset = {
    op: 'recover',
    email: 'admin@example.org',
    code: 'a'.repeat(48),
    password: 'example-only-password',
  }
  expect(operation.safeParse(reset).success).toBe(true)
  for (const extra of [{ id: 'user' }, { code: 'short' }, { password: 'short' }, { role: 'owner' }]) {
    expect(operation.safeParse({ ...reset, ...extra }).success).toBe(false)
  }
  expect(operation.safeParse({ ...reset, op: 'join', name: 'Example' }).success).toBe(true)
})
it('rejects owner grants and invalid workspace settings', () => {
  const invite = { op: 'invite', email: 'test@example.org', role: 'admin' }
  expect(management.safeParse(invite).success).toBe(true)
  expect(management.safeParse({ ...invite, role: 'owner' }).success).toBe(false)
  expect(
    management.safeParse({
      op: 'edit',
      timezone: 'nowhere',
      name: 'Example',
      currencyCode: 'USD',
      languageCode: 'en',
    }).success,
  ).toBe(false)
})
