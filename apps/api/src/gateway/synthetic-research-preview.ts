import { z } from 'zod'
import type {
  GatewayPreviewAdapter,
  GatewayResearchPreviewRequestV1,
  GatewayResearchPreviewResponseV1,
} from '@social-medea/shared-types'

export const researchPreviewRequestSchema = z.strictObject({
  version: z.literal(1),
  mode: z.literal('synthetic'),
  specialist: z.literal('researcher'),
  capability: z.literal('research-summary'),
  client: z.enum(['fixture-client-a', 'fixture-client-b']),
  scenario: z.literal('fictional-pilot-review'),
  sourceVersion: z.literal(1),
})

const pilot = { id: 'fixture-pilot-report', title: 'Fictional queue pilot report' } as const
const scope = { id: 'fixture-scope-note', title: 'Fictional pilot scope note' } as const
const observation = 'The fictional pilot reports shorter queue times for one test shift.'
const caveat = 'One fictional shift is not enough to establish a repeatable effect.'

const responseSchema = z.strictObject({
  version: z.literal(1),
  mode: z.literal('synthetic'),
  specialist: z.literal('researcher'),
  capability: z.literal('research-summary'),
  status: z.literal('review-required'),
  sourceVersion: z.literal(1),
  sources: z.tuple([
    z.strictObject({ id: z.literal(pilot.id), title: z.literal(pilot.title) }),
    z.strictObject({ id: z.literal(scope.id), title: z.literal(scope.title) }),
  ]),
  findings: z.tuple([z.strictObject({
    code: z.literal('PILOT_OBSERVATION'),
    sourceId: z.literal(pilot.id),
    summary: z.literal(observation),
  })]),
  unresolvedIssues: z.tuple([z.strictObject({
    code: z.literal('REPLICATION_NEEDED'),
    sourceId: z.literal(scope.id),
    summary: z.literal(caveat),
  })]),
})

const sourceV1 = Object.freeze({
  'fictional-pilot-review': Object.freeze({ pilot: Object.freeze(pilot), scope: Object.freeze(scope), observation, caveat }),
})

const researcherAdapter: GatewayPreviewAdapter<
  'researcher',
  GatewayResearchPreviewRequestV1['scenario'],
  GatewayResearchPreviewResponseV1['data']
> = {
  specialist: 'researcher',
  capability: 'research-summary',
  preview(scenario) {
    const fixture = sourceV1[scenario]
    return {
      version: 1,
      mode: 'synthetic',
      specialist: 'researcher',
      capability: 'research-summary',
      status: 'review-required',
      sourceVersion: 1,
      sources: [fixture.pilot, fixture.scope],
      findings: [{ code: 'PILOT_OBSERVATION', sourceId: fixture.pilot.id, summary: fixture.observation }],
      unresolvedIssues: [{ code: 'REPLICATION_NEEDED', sourceId: fixture.scope.id, summary: fixture.caveat }],
    }
  },
}

export function researchPreview(scenario: GatewayResearchPreviewRequestV1['scenario']) {
  return responseSchema.parse(researcherAdapter.preview(scenario))
}
