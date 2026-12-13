import { expect, it, vi } from 'vitest'
import { sealServers, openServers } from '../../../electron/servers/server-vault'
vi.mock('electron', () => ({ dialog: {} }))
vi.mock('../../../electron/auth/session-manager', () => ({ serverVaultRequest: vi.fn() }))
vi.mock('../../../electron/servers/server-storage', () => ({ withServerStorage: vi.fn() }))
const server = {
  id: 'local',
  scope: 'dev',
  createdAt: '',
  updatedAt: '',
  host: 'example.org',
  port: 22,
  username: 'root',
  name: 'Test',
  fingerprint: 'SHA256:' + 'a'.repeat(43),
  authType: 'password' as const,
  secret: { password: 'sensitive-example' },
}
it('binds server vaults to their context, authenticates contents and omits local IDs', async () => {
  const pw = 'example passphrase 123'
  const value = await sealServers([server], pw, 'one')
  expect(value).not.toContain(server.secret.password)
  const [entry] = await openServers(value, pw, 'one')
  expect(entry.secret).toEqual(server.secret)
  expect(entry).not.toHaveProperty('scope')
  expect(entry).not.toHaveProperty('id')
  await expect(openServers(value, pw, 'two')).rejects.toThrow()
  await expect(openServers(value, pw + 'x', 'one')).rejects.toThrow()
  await expect(openServers(value.slice(0, -5) + 'abcde', pw, 'one')).rejects.toThrow()
}, 30000)

import { mergeVault } from '../../../electron/servers/vault-sync'
it('merges independent edits while preserving IDs and rejects changed pins, conflicts and removals', () => {
  const baseline = mergeVault('dev', [server], [], []).baseline
  const remote = { ...baseline[0], name: 'Remote' }
  expect(mergeVault('dev', [server], [remote], baseline).rows[0]).toMatchObject({
    name: 'Remote',
    id: server.id,
  })
  expect(mergeVault('dev', [{ ...server, name: 'Local' }], baseline, baseline).upload).toBe(true)
  expect(() => mergeVault('dev', [{ ...server, name: 'Local' }], [remote], baseline)).toThrow()
  expect(() => mergeVault('dev', [server], [{ ...remote, fingerprint: 'another' }], baseline)).toThrow()
  expect(() => mergeVault('dev', [], [remote], baseline)).toThrow()
  expect(mergeVault('dev', [], [remote], []).incoming).toEqual([remote])
})
