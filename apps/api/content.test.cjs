const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { ContentController, draft, variations } = require('./dist/content/content.controller')
const { workspaceStorage } = require('./dist/common/context/workspace-context')
const { seal } = require('./dist/ai/credentials')
const { generateArtwork } = require('./dist/ai/models')
const workspaceId = randomUUID(),
  brandId = randomUUID(),
  clientId = randomUUID(),
  connectionId = randomUUID()
const user = { workspaceId, userId: randomUUID(), role: 'owner' }
const copy = { caption: 'Reef trip', hashtags: '#sea', imagePrompt: 'Blue lagoon' }
process.env.AI_CREDENTIAL_KEY = 'a'.repeat(64)
test('generated variations cannot set approval or attachment fields', () => {
  assert.throws(() => variations(JSON.stringify({ options: [{ ...copy, status: 'approved' }] })))
  assert.throws(() => variations(JSON.stringify({ options: [{ ...copy, assetId: randomUUID() }] })))
  const d = { ...copy, brandId, platform: 'Instagram', brief: '', assetId: null, day: null }
  assert.ok(draft.safeParse(d).success)
  for (const patch of [
    { day: '2026-02-30' },
    { approvedBy: user.userId },
    { platform: 'invalid' },
    { workspaceId },
  ])
    assert.ok(!draft.safeParse({ ...d, ...patch }).success)
})
test('generation scopes connection and brand, sends only opted in knowledge and rejects stale data', async (t) => {
  const date = new Date()
  const controller = new ContentController({
    brand: {
      findFirst: async ({ where }) => {
        assert.equal(where.workspaceId, workspaceId)
        assert.equal(where.id, brandId)
        return {
          clientId,
          id: brandId,
          name: 'Reef',
          updatedAt: date,
          createdAt: date,
          contentGuidelines: {
            knowledge: {
              documents: [
                { title: 'a', text: 'public-facts', allowAI: true },
                { title: 'b', text: 'hidden-facts', allowAI: false },
              ],
            },
          },
        }
      },
    },
    aiConnection: {
      findFirst: async ({ where }) => {
        assert.deepEqual(where, { id: connectionId, active: true, workspaceId })
        return {
          model: 'demo',
          provider: 'openai',
          credential: seal('fake', workspaceId + ':' + connectionId + ':openai'),
        }
      },
    },
  })
  const prompts = []
  t.mock.method(global, 'fetch', async (url, opts) => {
    prompts.push(JSON.parse(opts.body).messages[0].content)
    return Response.json({ choices: [{ message: { content: JSON.stringify({ options: [copy] }) } }] })
  })
  const q = {
    clientId,
    brandId,
    updatedAt: date.toISOString(),
    platform: 'LinkedIn',
    brief: 'Trip',
    connectionId,
  }
  await workspaceStorage.run(user, async () => {
    assert.deepEqual((await controller.generate(q)).data, [copy])
    await controller.generate({ ...q, includeKnowledge: true })
    await assert.rejects(controller.generate({ ...q, updatedAt: new Date(0).toISOString() }), /Refresh/)
  })
  assert.equal(prompts.length, 2)
  assert.ok(!prompts[0].includes('public-facts'))
  assert.ok(prompts[1].includes('public-facts'))
  assert.ok(prompts.every((p) => !p.includes('hidden-facts') && p.includes('LinkedIn')))
})
test('image generation uses fixed provider endpoint and rejects non-PNG responses', async (t) => {
  const payloads = []
  t.mock.method(global, 'fetch', async (url, options) => {
    payloads.push([url, JSON.parse(options.body)])
    return Response.json({ data: [{ b64_json: 'invalid' }] })
  })
  await assert.rejects(generateArtwork('fake', 'Ocean'), /PNG/)
  assert.equal(payloads[0][0], 'https://api.openai.com/v1/images/generations')
  assert.equal(payloads[0][1].prompt, 'Ocean')
})
test('submission checks platform length before writing', async () => {
  const controller = new ContentController({
    brand: { findFirst: async () => ({ id: brandId }) },
    contentPost: {
      findFirst: async () => ({
        ...copy,
        caption: 'a'.repeat(280),
        day: '2027-01-01',
        brandId,
        platform: 'X',
      }),
    },
  })
  await workspaceStorage.run(user, () =>
    assert.rejects(controller.submit({ id: randomUUID(), revision: 1 }), /platform limit/),
  )
})
