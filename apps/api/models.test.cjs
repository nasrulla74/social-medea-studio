const { test } = require('node:test')
const assert = require('node:assert/strict')
const { listModels, testModel } = require('./dist/ai/models')

test('catalogues paginate, normalize Gemini IDs and preserve provider-specific IDs', async (t) => {
  const pages = [
    { models: [{ name: 'models/b' }], nextPageToken: 'page 2' },
    { models: [{ name: 'models/a' }, { name: 'models/b' }] },
    { data: [{ id: 'claude' }], has_more: true, last_id: 'claude' },
    { data: [{ id: 'other' }] },
    { data: [{ id: 'org/name' }] },
    { data: [{ id: 'gpt-X' }] },
  ]
  const calls = t.mock.method(global, 'fetch', async () => Response.json(pages.shift()))
  assert.deepEqual(await listModels('google', 'secret'), ['a', 'b'])
  assert.match(calls.mock.calls[1].arguments[0], /pageToken=page\+2/)
  assert.deepEqual(await listModels('anthropic', 'secret'), ['claude', 'other'])
  assert.match(calls.mock.calls[3].arguments[0], /after_id=claude/)
  assert.deepEqual(await listModels('openrouter', 'secret'), ['org/name'])
  assert.deepEqual(await listModels('openai', 'secret'), ['gpt-X'])
  for (const {
    arguments: [url, opts],
  } of calls.mock.calls) {
    assert.ok(!url.includes('secret'))
    assert.equal(opts.redirect, 'error')
  }
})
test('test submits the selected model and requires a correct answer', async (t) => {
  const calls = t.mock.method(global, 'fetch', async () =>
    Response.json({ choices: [{ message: { content: 'Red.' } }] }),
  )
  assert.equal((await testModel('openai', 'secret', 'GPT-5.6')).verified, true)
  const [url, options] = calls.mock.calls[0].arguments
  assert.equal(url, 'https://api.openai.com/v1/chat/completions')
  const body = JSON.parse(options.body)
  assert.equal(body.model, 'gpt-5.6')
  assert.match(body.messages[0].content[1].image_url.url, /^data:image\/png;base64,/)
  calls.mock.mockImplementation(async () =>
    Response.json({ choices: [{ message: { content: 'blue' } }] }),
  )
  await assert.rejects(testModel('openrouter', 'secret', 'org/name'), /did not identify/)
  calls.mock.mockImplementation(async () => new Response('secret', { status: 429 }))
  await assert.rejects(
    testModel('anthropic', 'secret', 'claude'),
    (e) => /quota/.test(e.message) && !e.message.includes('secret'),
  )
  await assert.rejects(testModel('google', 'secret', '../escape'), /Gemini/)
})
