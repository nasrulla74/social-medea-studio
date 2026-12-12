import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
function key(): Buffer {
  const value = process.env.AI_CREDENTIAL_KEY ?? ''
  if (!/^[a-fA-F0-9]{64}$/.test(value)) throw new Error('AI credential encryption is not configured.')
  return Buffer.from(value, 'hex')
}
export function seal(value: string, scope: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  cipher.setAAD(Buffer.from(scope))
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), encrypted].map(v => v.toString('base64')).join('.')
}
export function unseal(value: string, scope: string): string {
  const [iv, tag, data] = value.split('.').map(v => Buffer.from(v, 'base64'))
  const cipher = createDecipheriv('aes-256-gcm', key(), iv)
  cipher.setAAD(Buffer.from(scope))
  cipher.setAuthTag(tag)
  return Buffer.concat([cipher.update(data), cipher.final()]).toString('utf8')
}
