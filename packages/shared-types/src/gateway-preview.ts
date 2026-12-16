export interface GatewayCapabilityByRole {
  'tax-specialist': 'tax-research'
  accountant: 'invoice-reconciliation'
  developer: 'development-review'
  'hr-officer': 'employment-review'
  'xpat-administrator': 'permit-preparation'
  'it-administrator': 'operations-review'
  researcher: 'research-summary'
  'social-media-manager': 'content-planning'
}

export type GatewaySpecialistId = keyof GatewayCapabilityByRole
export type SyntheticPreviewClient = 'fixture-client-a' | 'fixture-client-b'
export type SyntheticReconciliationCase = 'matched' | 'partial' | 'overpaid' | 'invalid'

export interface GatewayPreviewRequestV1 {
  version: 1
  mode: 'synthetic'
  specialist: 'accountant'
  capability: 'invoice-reconciliation'
  client: SyntheticPreviewClient
  scenario: SyntheticReconciliationCase
}

export interface GatewayPreviewResponseV1 {
  success: true
  data: {
    version: 1
    mode: 'synthetic'
    specialist: 'accountant'
    capability: 'invoice-reconciliation'
    status: 'matched' | 'review-required'
    amounts: {
      currency: 'MVR'
      invoiceMinor: number
      paymentMinor: number
      differenceMinor: number
      excessMinor?: number
    }
    findings: readonly ('AMOUNTS_MATCH' | 'PARTIAL_PAYMENT' | 'OVERPAYMENT')[]
    unresolvedIssues: readonly ('REMAINING_BALANCE' | 'UNALLOCATED_EXCESS')[]
  }
}

export interface GatewayPreviewAdapter<Id extends GatewaySpecialistId, Input, Output> {
  readonly specialist: Id
  readonly capability: GatewayCapabilityByRole[Id]
  preview(input: Input): Output
}

export interface GatewayResearchPreviewRequestV1 {
  version: 1
  mode: 'synthetic'
  specialist: 'researcher'
  capability: 'research-summary'
  client: SyntheticPreviewClient
  scenario: 'fictional-pilot-review'
  sourceVersion: 1
}

export interface GatewayResearchPreviewResponseV1 {
  success: true
  data: {
    version: 1
    mode: 'synthetic'
    specialist: 'researcher'
    capability: 'research-summary'
    status: 'review-required'
    sourceVersion: 1
    sources: readonly { id: 'fixture-pilot-report' | 'fixture-scope-note'; title: string }[]
    findings: readonly {
      code: 'PILOT_OBSERVATION'
      sourceId: 'fixture-pilot-report'
      summary: string
    }[]
    unresolvedIssues: readonly {
      code: 'REPLICATION_NEEDED'
      sourceId: 'fixture-scope-note'
      summary: string
    }[]
  }
}

export type SyntheticGatewayPreviewRequestV1 = GatewayPreviewRequestV1 | GatewayResearchPreviewRequestV1
export type SyntheticGatewayPreviewResponseV1 = GatewayPreviewResponseV1 | GatewayResearchPreviewResponseV1
