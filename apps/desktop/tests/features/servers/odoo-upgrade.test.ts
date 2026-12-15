import { describe, expect, it } from 'vitest'
import { odooRequest } from '@/features/servers/odoo'

const source = {
  serverId: '12345678-1234-4123-8123-123456789abc',
  id: '12345678-1234-4123-8123-123456789abd',
  name: 'Test migration',
  op: 'upgrade',
  source: '18.0',
  target: '19.0',
  resultId: null,
}
describe('standard Odoo upgrades', () => {
  it('permits only adjacent releases and separate result IDs', () => {
    expect(odooRequest.safeParse(source).success).toBe(true)
    expect(odooRequest.safeParse({
      ...source, source: '19.0', target: '20.0',
      resultId: '12345678-1234-4123-8123-123456789abe',
    }).success).toBe(true)
    for (const invalid of [
      { source: '17.0' }, { target: '20.0' }, { source: '19.0' },
      { id: '../other' }, { resultId: source.id }, { addons: true },
      { command: 'shell' }, { name: 'bad; command' }, { image: 'other' },
    ]) expect(odooRequest.safeParse({ ...source, ...invalid }).success).toBe(false)
  })
})
