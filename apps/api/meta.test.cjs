const { test } = require('node:test')
const assert = require('node:assert/strict')
const { publish, discover, enabled, loginURL } = require('./dist/meta/graph')
const { MetaWorker, validateMedia } = require('./dist/meta/worker')
Object.assign(process.env, {
  META_APP_ID: '123456',
  META_APP_SECRET: 'a'.repeat(32),
  META_REDIRECT_URI: 'https://example.org/api/v1/meta/callback',
  META_PUBLISHING: 'true',
})
test('OAuth uses a fixed destination and no app secret in browser', () => {
  const url = new URL(loginURL('state'))
  assert.equal(url.hostname, 'www.facebook.com')
  assert.equal(url.searchParams.get('state'), 'state')
  assert.equal(url.searchParams.get('redirect_uri'), process.env.META_REDIRECT_URI)
  assert.ok(!url.href.includes(process.env.META_APP_SECRET))
})
test('discovery follows cursor only, never a provider supplied URL', async (t) => {
  const calls = []
  t.mock.method(global, 'fetch', async (url) => {
    calls.push(url)
    return Response.json(
      calls.length <= 2
        ? { access_token: 'fake', expires_in: 600 }
        : calls.length === 3
          ? {
              data: [
                {
                  id: '23',
                  access_token: 'fake',
                  name: 'Page',
                  instagram_business_account: { id: '44' },
                },
              ],
              paging: { next: 'https://invalid.example', cursors: { after: 'cursor' } },
            }
          : { data: [] },
    )
  })
  const pages = await discover('example')
  assert.deepEqual(
    pages.map((p) => p.target),
    ['23', '44'],
  )
  assert.equal(calls.length, 4)
  assert.ok(calls.every((url) => new URL(url).hostname === 'graph.facebook.com'))
})
test('Instagram checks container readiness before publishing', async (t) => {
  const calls = []
  t.mock.method(global, 'fetch', async (url, options) => {
    calls.push([new URL(url).pathname, options.method])
    return Response.json([{ id: '123' }, { status_code: 'FINISHED' }, { id: '456' }][calls.length - 1])
  })
  assert.equal(await publish('Instagram', '11', 'fake', 'hello', 'https://example.org/photo'), '456')
  assert.deepEqual(
    calls.map(([p, m]) => [p.split('/').pop(), m]),
    [
      ['media', 'POST'],
      ['123', 'GET'],
      ['media_publish', 'POST'],
    ],
  )
})
test('unconfirmed writes cannot be retried automatically', async (t) => {
  t.mock.method(global, 'fetch', async () => {
    throw Error('private token')
  })
  await assert.rejects(
    publish('Facebook', '11', 'fake', 'post'),
    (e) => e.uncertain && !e.message.includes('private'),
  )
})
test('refused write is distinguished from missing confirmation', async (t) => {
  t.mock.method(global, 'fetch', async () => Response.json({ error: { code: 190 } }, { status: 400 }))
  await assert.rejects(
    publish('Facebook', '11', 'fake', 'post'),
    (e) => !e.uncertain && e.message.includes('Reconnect'),
  )
})
test('worker exits without a successful atomic claim', async () => {
  let called = 0
  const worker = new MetaWorker({
    metaDelivery: {
      updateMany: async ({ where }) => {
        called++
        assert.equal(where.status, 'pending')
        return { count: 0 }
      },
    },
  })
  await worker.run({ id: 'x', workspaceId: 'w', attempts: 0 })
  assert.equal(called, 1)
  process.env.META_PUBLISHING = 'false'
  assert.equal(enabled(), false)
  await worker.run({ id: 'x' })
  assert.equal(called, 1)
})
test('rejects unsupported and archived media', () => {
  const a = { ready: true, archived: false, mime: 'image/jpeg', size: 1024 }
  validateMedia('Facebook', null)
  validateMedia('Instagram', a)
  for (const bad of [
    null,
    { ...a, archived: true },
    { ...a, mime: 'image/png' },
    { ...a, size: 9000000 },
  ])
    assert.throws(() => validateMedia('Instagram', bad))
})


test('Meta callback uses the current display brand for an incomplete or expired login', async () => {
  const { CallbackController } = require('./dist/meta/meta.controller')
  let lookups = 0
  const controller = new CallbackController({
    metaFlow: { updateManyAndReturn: async () => { lookups++; return [] } },
  })
  const expected = 'Meta login incomplete or expired. Start again in Appeul Nexus.'
  assert.equal(await controller.callback({}), expected)
  assert.equal(lookups, 0)
  assert.equal(await controller.callback({ state: 'a'.repeat(64), code: 'synthetic' }), expected)
  assert.equal(lookups, 1)
})
