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
export type SyntheticReconciliationCase = 'matched' | 'partial' | 'invalid'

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
    }
    findings: readonly ('AMOUNTS_MATCH' | 'PARTIAL_PAYMENT')[]
    unresolvedIssues: readonly ('REMAINING_BALANCE')[]
  }
}

export interface GatewayPreviewAdapter<Id extends GatewaySpecialistId, Input, Output> {
  readonly specialist: Id
  readonly capability: GatewayCapabilityByRole[Id]
  preview(input: Input): Output
}
