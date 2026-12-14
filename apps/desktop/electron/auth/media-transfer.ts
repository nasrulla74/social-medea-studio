import { isArrayBuffer } from 'node:util/types'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import {
  mediaLimit,
  mediaMime,
  type DesktopBusinessRequest,
  type DesktopBusinessResponse,
} from '@social-medea/shared-types'

const upload = z.strictObject({
  bytes: z
    .custom<ArrayBuffer>(isArrayBuffer)
    .refine((b) => b.byteLength > 0 && b.byteLength <= mediaLimit),
  brandId: z.uuid(),
  name: z.string().max(200),
  folder: z.string().max(80),
  tags: z.array(z.string().max(50)).max(30),
  thumbnail: z.string().max(20000).nullable(),
})
const access = z.strictObject({ id: z.uuid(), action: z.enum(['Preview', 'Download', 'Edit image']) })
const ticket = z.object({
  url: z.string().regex(/^https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com\/[a-z0-9-]+\/studio\//),
})
const hash = (bytes: ArrayBuffer) => createHash('sha256').update(new Uint8Array(bytes)).digest('hex')
export function checkFile(name: string, bytes: ArrayBuffer) {
  const mime = mediaMime(name)
  const b = Buffer.from(bytes)
  const head = b.subarray(0, 16).toString('latin1')
  const valid =
    mime === 'image/png'
      ? head.startsWith('\x89PNG\r\n\x1a\n')
      : mime === 'image/jpeg'
        ? head.startsWith('\xff\xd8\xff')
        : mime === 'image/gif'
          ? head.startsWith('GIF8')
          : mime === 'image/webp'
            ? head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP'
            : mime === 'video/webm'
              ? head.startsWith('\x1a\x45\xdf\xa3')
              : mime?.startsWith('video/')
                ? ['ftyp', 'moov', 'mdat'].includes(head.slice(4, 8))
                : mime === 'application/pdf'
                  ? head.startsWith('%PDF-')
                  : mime?.startsWith('text/')
                    ? !b.includes(0)
                    : mime && head.startsWith('PK\x03\x04')
  if (!valid) throw Error('Unsupported file or file contents do not match the extension.')
}
export async function transfer(
  input: DesktopBusinessRequest,
  send: (r: DesktopBusinessRequest) => Promise<DesktopBusinessResponse>,
  current: () => boolean,
) {
  if (input.method !== 'POST') throw Error('Invalid media request.')
  const call = (op: string, body: unknown) => send({ ...input, path: '/media/' + op, body })
  const options = {
    redirect: 'error',
    credentials: 'omit',
    signal: AbortSignal.timeout(300000),
  } as const
  try {
    if (input.path === '/media/upload') {
      const { bytes, ...metadata } = upload.parse(input.body)
      checkFile(metadata.name, bytes)
      const md5 = createHash('md5').update(new Uint8Array(bytes)).digest('base64')
      const res = await call('prepare', {
        ...metadata,
        md5,
        sha256: hash(bytes),
        size: bytes.byteLength,
      })
      if (res.status >= 300) return res
      const { id, url } = ticket.extend({ id: z.uuid() }).parse((res.body as { data: unknown }).data)
      if (!current()) throw Error()
      const result = await fetch(url, {
        ...options,
        method: 'PUT',
        body: bytes,
        headers: {
          'content-md5': md5,
          'content-type': 'application/octet-stream',
          'content-length': String(bytes.byteLength),
        },
      })
      await result.body?.cancel()
      if (!result.ok || !current()) throw Error()
      return await call('finish', { id })
    }
    const res = await call('access', access.parse(input.body))
    if (res.status >= 300) return res
    const { url, size, sha256 } = ticket
      .extend({ size: z.int().positive().max(mediaLimit), sha256: z.string().length(64) })
      .parse((res.body as { data: unknown }).data)
    if (!current()) throw Error()
    const response = await fetch(url, options)
    if (
      !response.ok ||
      Number(response.headers.get('content-length')) !== size ||
      response.headers.get('content-encoding')
    ) {
      await response.body?.cancel()
      throw Error()
    }
    const bytes = await response.arrayBuffer()
    if (!current() || bytes.byteLength !== size || hash(bytes) !== sha256) throw Error()
    return { status: 200, body: { success: true, data: bytes } }
  } catch {
    return {
      status: 400,
      body: { message: 'Transfer failed. Check file type, size, network and R2 permissions.' },
    }
  }
}
