import { afterEach, expect, it, vi } from 'vitest'
import { transfer } from '../../../electron/auth/media-transfer'
const id = '8e3a2888-d78c-4191-8f08-11ba3b2a77a6'
const url = 'https://' + 'a'.repeat(32) + '.r2.cloudflarestorage.com/bucket/studio/example'
const input = {
  method: 'POST' as const,
  workspaceId: id,
  path: '/media/download',
  body: { id, action: 'Preview' },
}
const sha256 = '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824'
const reply = (data: unknown) => ({ status: 201, body: { success: true, data } })
afterEach(() => vi.unstubAllGlobals())
it('checks R2 origin, session and downloaded bytes', async () => {
  const get = vi.fn(async () => new Response('hello', { headers: { 'content-length': '5' } }))
  vi.stubGlobal('fetch', get)
  const download = (target: string, hash: string, current = true) =>
    transfer(
      input,
      async () => reply({ url: target, size: 5, sha256: hash }),
      () => current,
    )
  expect((await download('https://example.com', sha256)).status).toBe(400)
  expect((await download(url, sha256, false)).status).toBe(400)
  expect(get).not.toHaveBeenCalled()
  expect((await download(url, '0'.repeat(64))).status).toBe(400)
  expect((await download(url, sha256)).status).toBe(200)
})
it('sends only metadata to the API and finishes only after a successful PUT', async () => {
  const put = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null))
  vi.stubGlobal('fetch', put)
  const send = vi.fn(async (r: { path: string; body?: unknown }) =>
    r.path === '/media/prepare' ? reply({ id, url }) : reply(true),
  )
  const upload = (name: string) =>
    transfer(
      {
        ...input,
        path: '/media/upload',
        body: {
          name,
          brandId: id,
          folder: 'Docs',
          tags: [],
          thumbnail: null,
          bytes: new TextEncoder().encode('hello').buffer,
        },
      },
      send,
      () => true,
    )
  expect((await upload('test.jpg')).status).toBe(400)
  expect(send).not.toHaveBeenCalled()
  expect((await upload('test.txt')).status).toBe(400)
  expect(send).toHaveBeenCalledTimes(1)
  expect(send.mock.calls[0][0].body).toMatchObject({ sha256, size: 5 })
  expect(send.mock.calls[0][0].body).not.toHaveProperty('bytes')
  expect(await upload('test.txt')).toEqual(reply(true))
  expect(send.mock.calls[2][0].path).toBe('/media/finish')
})
