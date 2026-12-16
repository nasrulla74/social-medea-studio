import { BadRequestException, ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common'
import { z } from 'zod'
import type {
  GatewayPreviewAdapter,
  GatewayPreviewRequestV1,
  GatewayPreviewResponseV1,
  SyntheticPreviewClient,
  SyntheticReconciliationCase,
} from '@social-medea/shared-types'
import { syntheticPreviewEnabled } from './synthetic-preview-http'
import type { WorkspaceContext } from '../common/context/workspace-context'

const previewSchema = z.strictObject({
  version: z.literal(1),
  mode: z.literal('synthetic'),
  specialist: z.literal('accountant'),
  capability: z.literal('invoice-reconciliation'),
  client: z.enum(['fixture-client-a', 'fixture-client-b']),
  scenario: z.enum(['matched', 'partial', 'invalid']),
})

const responseCommon = {
  version: z.literal(1),
  mode: z.literal('synthetic'),
  specialist: z.literal('accountant'),
  capability: z.literal('invoice-reconciliation'),
  amounts: z.strictObject({
    currency: z.literal('MVR'),
    invoiceMinor: z.int().positive(),
    paymentMinor: z.int().nonnegative(),
    differenceMinor: z.int().nonnegative(),
  }),
}

const previewResponseSchema = z.discriminatedUnion('status', [
  z.strictObject({
    ...responseCommon,
    status: z.literal('matched'),
    findings: z.tuple([z.literal('AMOUNTS_MATCH')]),
    unresolvedIssues: z.tuple([]),
  }),
  z.strictObject({
    ...responseCommon,
    status: z.literal('review-required'),
    findings: z.tuple([z.literal('PARTIAL_PAYMENT')]),
    unresolvedIssues: z.tuple([z.literal('REMAINING_BALANCE')]),
  }),
]).refine(data => {
  const { invoiceMinor, paymentMinor, differenceMinor } = data.amounts
  return invoiceMinor - paymentMinor === differenceMinor &&
    (data.status === 'matched' ? differenceMinor === 0 : differenceMinor > 0)
})

const previewGrants: readonly {
  readonly userId: string
  readonly workspaceId: string
  readonly client: SyntheticPreviewClient
}[] = [
  { userId: 'fixture-user-a', workspaceId: 'fixture-workspace', client: 'fixture-client-a' },
  { userId: 'fixture-user-b', workspaceId: 'fixture-workspace', client: 'fixture-client-b' },
]

const fixtures = {
  matched: { invoiceMinor: 10000, paymentMinor: 10000 },
  partial: { invoiceMinor: 10000, paymentMinor: 7500 },
  invalid: { invoiceMinor: 10000, paymentMinor: -1 },
} as const satisfies Record<SyntheticReconciliationCase, {
  invoiceMinor: number
  paymentMinor: number
}>

const accountantAdapter: GatewayPreviewAdapter<
  'accountant',
  SyntheticReconciliationCase,
  GatewayPreviewResponseV1['data']
> = {
  specialist: 'accountant',
  capability: 'invoice-reconciliation',
  preview(scenario) {
    const { invoiceMinor, paymentMinor } = fixtures[scenario]
    const differenceMinor = invoiceMinor - paymentMinor
    return {
      version: 1,
      mode: 'synthetic',
      specialist: 'accountant',
      capability: 'invoice-reconciliation',
      status: differenceMinor === 0 ? 'matched' : 'review-required',
      amounts: { currency: 'MVR', invoiceMinor, paymentMinor, differenceMinor },
      findings: differenceMinor === 0 ? ['AMOUNTS_MATCH'] : ['PARTIAL_PAYMENT'],
      unresolvedIssues: differenceMinor === 0 ? [] : ['REMAINING_BALANCE'],
    }
  },
}

export function syntheticPreview(context: WorkspaceContext, raw: unknown): GatewayPreviewResponseV1 {
  if (!syntheticPreviewEnabled()) {
    throw new NotFoundException()
  }
  const parsed = previewSchema.safeParse(raw)
  if (!parsed.success) {
    throw new BadRequestException({ code: 'INVALID_PREVIEW', message: 'A valid synthetic preview request is required.' })
  }
  const request: GatewayPreviewRequestV1 = parsed.data
  if (!previewGrants.some(grant =>
    grant.workspaceId === context.workspaceId && grant.userId === context.userId && grant.client === request.client
  )) {
    throw new ForbiddenException({ code: 'PREVIEW_FORBIDDEN', message: 'Synthetic client preview access denied.' })
  }
  try {
    const data = previewResponseSchema.parse(accountantAdapter.preview(request.scenario))
    return { success: true, data }
  } catch {
    throw new UnprocessableEntityException({
      code: 'PREVIEW_UNAVAILABLE',
      message: 'The synthetic preview could not be prepared.',
    })
  }
}
