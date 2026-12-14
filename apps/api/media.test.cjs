const test = require('node:test')
const assert = require('node:assert/strict')
const { seal } = require('./dist/ai/credentials')
const { scope, sign, verify } = require('./dist/media/r2')
process.env.AI_CREDENTIAL_KEY = 'a'.repeat(64)
const store = { workspaceId: 'example', account: 'b'.repeat(32), bucket: 'private-bucket' }
const keys = { accessKeyId: 'a'.repeat(32), secretAccessKey: 's'.repeat(64) }
store.credential = seal(JSON.stringify(keys), scope(store))
const file = {
  size: 5,
  md5: 'XUFAKrxLKna5cZ2REBfFkg==',
  id: 'file',
  clientId: 'client',
  brandId: 'brand',
}
test('R2 upload signature binds size, type, checksum and workspace', () => {
  const { url } = sign(store, 'PUT', 'client/brand/file', file)
  const { pathname, searchParams } = new URL(url)
  assert.equal(pathname, '/private-bucket/studio/example/client/brand/file')
  assert.equal(searchParams.get('X-Amz-Expires'), '300')
  assert.equal(searchParams.get('X-Amz-SignedHeaders'), 'content-length;content-md5;content-type;host')
  assert.ok(!url.includes(keys.secretAccessKey))
  assert.throws(() => sign({ ...store, workspaceId: 'another' }, 'GET', 'file'))
  assert.throws(() => sign({ ...store, account: 'example.org' }, 'GET', 'file'))
})
test('mismatched R2 ETag prevents publication', async (t) => {
  t.mock.method(
    global,
    'fetch',
    async () => new Response(null, { headers: { 'content-length': '5', etag: 'incorrect' } }),
  )
  await assert.rejects(verify(store, file), /verification failed/)
})
