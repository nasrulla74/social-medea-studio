import { BadRequestException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { MediaAsset, MediaStorage } from '@social-medea/database'
import { unseal } from '../ai/credentials'

const aws4 = require('aws4') as { sign: (input: object, keys: object) => { path: string } }
export const credentials = z.strictObject({
  accessKeyId: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9]{16,64}$/),
  secretAccessKey: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9+/=_-]{32,128}$/),
})
export const destination = z.strictObject({
  account: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{32}$/),
  bucket: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
})
export type Store = Pick<MediaStorage, 'account' | 'bucket' | 'workspaceId' | 'credential'>
export const scope = (s: Omit<Store, 'credential'>) =>
  ['media', s.workspaceId, s.account, s.bucket].join(':')
export const objectKey = (a: MediaAsset) => [a.clientId, a.brandId, a.id].join('/')
export function sign(
  s: Store,
  method: 'GET' | 'HEAD' | 'PUT',
  key: string,
  file?: { md5: string; size: number },
) {
  const { account, bucket } = destination.parse({ account: s.account, bucket: s.bucket })
  const host = account + '.r2.cloudflarestorage.com'
  const headers: Record<string, string> = file
    ? {
        'content-md5': file.md5,
        'content-length': String(file.size),
        'content-type': 'application/octet-stream',
      }
    : {}
  const keys = credentials.parse(JSON.parse(unseal(s.credential, scope(s))))
  const path = '/' + bucket + '/studio/' + s.workspaceId + '/' + key + '?X-Amz-Expires=300'
  const signed = aws4.sign(
    { method, host, path, headers: { ...headers }, service: 's3', region: 'auto', signQuery: true },
    keys,
  )
  return { url: 'https://' + host + signed.path, headers }
}
async function check(s: Store, key: string, body?: string) {
  const method = body ? 'PUT' : 'HEAD'
  const { url, headers } = sign(
    s,
    method,
    key,
    body
      ? { size: Buffer.byteLength(body), md5: createHash('md5').update(body).digest('base64') }
      : undefined,
  )
  try {
    const r = await fetch(url, {
      method,
      headers,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    })
    await r.body?.cancel()
    if (r.ok) return r.headers
    throw new BadRequestException(
      'R2 returned ' + r.status + '. Check the account, bucket and object read/write permissions.',
    )
  } catch (e) {
    if (e instanceof BadRequestException) throw e
    throw new BadRequestException('Could not reach Cloudflare R2. Check the connection.')
  }
}
export async function probe(s: Store) {
  await check(s, 'connection-check', 'Studio')
  await check(s, 'connection-check')
}
export async function verify(s: Store, a: MediaAsset) {
  const headers = await check(s, objectKey(a))
  if (
    Number(headers.get('content-length')) !== a.size ||
    headers.get('etag')?.replaceAll('"', '') !== Buffer.from(a.md5, 'base64').toString('hex')
  )
    throw new BadRequestException('R2 verification failed. Upload the original file again.')
}
