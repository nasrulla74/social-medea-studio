import type { ServerAuthType, ServerDraft } from '../../src/features/servers/types'

export type ValidatedServer = {
  name: string
  host: string
  port: number
  username: string
  authType: ServerAuthType
}

export function validateServer(input: unknown): ValidatedServer {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid server details.')
  }
  const item = input as Partial<ServerDraft>
  const name = typeof item.name === 'string' ? item.name.trim() : ''
  const host = typeof item.host === 'string' ? item.host.trim() : ''
  const username = typeof item.username === 'string' ? item.username.trim() : ''
  const port = Number(item.port)
  if (name.length < 2 || name.length > 100) {
    throw new Error('Server name must contain 2–100 characters.')
  }
  if (!host || host.length > 253 || !/^[a-zA-Z0-9.:-]+$/.test(host) || host.startsWith('-')) {
    throw new Error('Enter a DNS hostname or IP address, without a URL.')
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SSH port must be between 1 and 65535.')
  }
  if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(username) || username.startsWith('-')) {
    throw new Error('Enter a valid SSH username.')
  }
  if (item.authType !== 'password' && item.authType !== 'key') {
    throw new Error('Choose password or SSH private key.')
  }
  return {name, host, port, username, authType: item.authType}
}

export function validateFingerprint(value: unknown): string {
  if (typeof value !== 'string' || !/^SHA256:[A-Za-z0-9+/]{43}$/.test(value)) {
    throw new Error('Verify and explicitly trust the server fingerprint before saving.')
  }
  return value
}

export function validateServerId(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/.test(value)) {
    throw new Error('Invalid server identifier.')
  }
  return value
}
