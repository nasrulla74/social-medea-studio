import { BadRequestException, ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common'
import { z } from 'zod'
import type {
  GatewayPreviewAdapter,
  SyntheticGatewayPreviewRequestV1,
  SyntheticGatewayPreviewResponseV1,
  GatewayPreviewResponseV1,
  SyntheticPreviewClient,
  SyntheticReconciliationCase,
} from '@social-medea/shared-types'
import { researchPreviewRequestSchema, researchPreview } from './synthetic-research-preview'
import { syntheticPreviewEnabled } from './synthetic-preview-http'
import type { WorkspaceContext } from '../common/context/workspace-context'

const accountantRequestSchema = z.strictObject({
  version: z.literal(1),
  mode: z.literal('synthetic'),
  specialist: z.literal('accountant'),
  capability: z.literal('invoice-reconciliation'),
  client: z.enum(['fixture-client-a', 'fixture-client-b']),
  scenario: z.enum(['matched', 'partial', 'overpaid', 'invalid']),
})

const previewSchema = z.discriminatedUnion('specialist', [accountantRequestSchema, researchPreviewRequestSchema])

const amountFields = {
  currency: z.literal('MVR'),
  invoiceMinor: z.int().positive(),
  paymentMinor: z.int().nonnegative(),
  differenceMinor: z.int().nonnegative(),
}

const responseCommon = {
  version: z.literal(1),
  mode: z.literal('synthetic'),
  specialist: z.literal('accountant'),
  capability: z.literal('invoice-reconciliation'),
  amounts: z.strictObject(amountFields),
}

const accountantResponseSchema = z.union([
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
  z.strictObject({
    ...responseCommon,
    status: z.literal('review-required'),
    amounts: z.strictObject({ ...amountFields, excessMinor: z.int().positive() }),
    findings: z.tuple([z.literal('OVERPAYMENT')]),
    unresolvedIssues: z.tuple([z.literal('UNALLOCATED_EXCESS')]),
  }),
]).refine(data => {
  const { invoiceMinor, paymentMinor, differenceMinor } = data.amounts
  if ('excessMinor' in data.amounts) {
    return differenceMinor === 0 && paymentMinor - invoiceMinor === data.amounts.excessMinor
  }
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
  overpaid: { invoiceMinor: 10000, paymentMinor: 12500 },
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
    const excessMinor = paymentMinor > invoiceMinor ? paymentMinor - invoiceMinor : 0
    return {
      version: 1,
      mode: 'synthetic',
      specialist: 'accountant',
      capability: 'invoice-reconciliation',
      status: differenceMinor === 0 ? 'matched' : 'review-required',
      amounts: {
        currency: 'MVR', invoiceMinor, paymentMinor,
        differenceMinor: excessMinor ? 0 : differenceMinor,
        ...(excessMinor ? { excessMinor } : {}),
      },
      findings: excessMinor ? ['OVERPAYMENT'] : differenceMinor === 0 ? ['AMOUNTS_MATCH'] : ['PARTIAL_PAYMENT'],
      unresolvedIssues: excessMinor ? ['UNALLOCATED_EXCESS'] : differenceMinor === 0 ? [] : ['REMAINING_BALANCE'],
    }
  },
}

export function syntheticPreview(context: WorkspaceContext, raw: unknown): SyntheticGatewayPreviewResponseV1 {
  if (!syntheticPreviewEnabled()) {
    throw new NotFoundException()
  }
  const parsed = previewSchema.safeParse(raw)
  if (!parsed.success) {
    throw new BadRequestException({ code: 'INVALID_PREVIEW', message: 'A valid synthetic preview request is required.' })
  }
  const request: SyntheticGatewayPreviewRequestV1 = parsed.data
  if (!previewGrants.some(grant =>
    grant.workspaceId === context.workspaceId && grant.userId === context.userId && grant.client === request.client
  )) {
    throw new ForbiddenException({ code: 'PREVIEW_FORBIDDEN', message: 'Synthetic client preview access denied.' })
  }
  try {
    if (request.specialist === 'researcher') return { success: true, data: researchPreview(request.scenario) }
    const data = accountantResponseSchema.parse(accountantAdapter.preview(request.scenario))
    return { success: true, data }
  } catch {
    throw new UnprocessableEntityException({
      code: 'PREVIEW_UNAVAILABLE',
      message: 'The synthetic preview could not be prepared.',
    })
  }
}
