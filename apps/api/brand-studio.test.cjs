const { test } = require('node:test')
const assert = require('node:assert/strict')
const { BrandsService } = require('./dist/brands/brands.service')
const { workspaceStorage } = require('./dist/common/context/workspace-context')
const { brandSchema } = require('./dist/common/validation/brand.schema')

test('directory scopes both client and brand reads to the authenticated workspace', async () => {
  const service = new BrandsService({
    client: {
      findMany: async (query) => {
        assert.deepEqual(query.where, { workspaceId: 'one', archivedAt: null })
        assert.deepEqual(query.select.brands.where, { workspaceId: 'one' })
        return [{ id: 'client', name: 'New client', code: 'C1', brands: [] }]
      },
    },
  })
  await assert.rejects(service.directory(), /workspace context/)
  const result = await workspaceStorage.run(
    { workspaceId: 'one', role: 'viewer', userId: 'viewer' },
    () => service.directory(),
  )
  assert.equal(result[0].brands.length, 0)
})

test('accounts for legacy profiles and validates audience age ranges and country codes', () => {
  const schema = brandSchema.shape.audiences
  const group = {
    name: 'Local',
    description: null,
    minimumAge: 18,
    maximumAge: 40,
    countries: ['MV'],
    locations: [],
    interests: [],
    goals: [],
    languages: [],
    painPoints: [],
    demographics: [],
  }
  assert.equal(schema.parse(undefined), undefined)
  assert.deepEqual(schema.parse([group]), [group])
  for (const patch of [
    { minimumAge: 55 },
    { maximumAge: -1 },
    { countries: ['Maldives'] },
    { name: '' },
    { unexpected: true },
  ]) {
    assert.equal(schema.safeParse([{ ...group, ...patch }]).success, false)
  }
})

const { parseReport, brandPrompt } = require('./dist/brands/intelligence')
test('validates suggestions and explicitly limits brand data sent to providers', () => {
  const report = {
    analysis: 'Summary',
    missing: [],
    contentPillars: ['Nature'],
    hashtags: ['#Nature'],
    voiceGuidelines: 'Clear',
    contentInstructions: 'Brief',
    audiences: [{ name: 'Visitors', description: 'Tourists', interests: [], goals: [], painPoints: [] }],
  }
  const prompt = brandPrompt(
    { name: 'Harbour', workspaceId: 'private', createdBy: 'private', website: 'private' },
    'Local',
  )
  assert.match(prompt, /Harbour/)
  assert.doesNotMatch(prompt, /private/)
  assert.deepEqual(parseReport(JSON.stringify(report)).audiences[0].countries, [])
  for (const raw of [
    'invalid',
    JSON.stringify({ ...report, status: 'active' }),
    JSON.stringify({ ...report, hashtags: [] }),
  ]) {
    assert.throws(() => parseReport(raw), /Incomplete AI report/)
  }
})

const { readKnowledge, aiKnowledge, knowledgeSchema } = require('./dist/brands/knowledge')
const { mapBrand } = require('./dist/brands/brands.mapper')
test('knowledge stays out of directory responses and AI receives only approved documents', () => {
  const record = {
    createdAt: new Date(),
    updatedAt: new Date(),
    voice: { preferredWords: ['Ocean'] },
    contentGuidelines: {
      contentPillars: ['Fishing'],
      knowledge: {
        documents: [
          { title: 'Private', text: 'private facts', allowAI: false },
          { title: 'Public', text: 'public facts', allowAI: true },
        ],
      },
    },
  }
  const knowledge = readKnowledge(record)
  assert.deepEqual(knowledge.approved, ['Ocean'])
  assert.deepEqual(knowledge.pillars, ['Fishing'])
  const brand = mapBrand(record)
  assert(!JSON.stringify(brand).includes('private facts'))
  assert(!brandPrompt(brand, '').includes('public facts'))
  const prompt = brandPrompt(brand, '', aiKnowledge(knowledge))
  assert(prompt.includes('public facts'))
  assert(!prompt.includes('private facts'))
  assert.equal(readKnowledge(record).documents.length, 2)
})
test('knowledge validates pricing, terminology, document size and FAQ answers', () => {
  const base = readKnowledge({ voice: null, contentGuidelines: null })
  for (const patch of [
    { approved: ['Hello'], prohibited: ['hello'] },
    { offerings: [{ name: 'Shirt', kind: 'Product', description: '', price: '-1', currency: 'MVR' }] },
    { documents: [{ title: 'Large', text: 'x'.repeat(40001), allowAI: false }] },
    { faqs: [{ question: 'Where?', answer: ' ' }] },
  ]) {
    assert(!knowledgeSchema.safeParse({ ...base, ...patch }).success)
  }
})
