export type EntryKind = 'out_invoice' | 'in_invoice' | 'out_refund' | 'in_refund'
export type Choice = { id: number; name: string }
export type Mapping = { company: number; income: number | null; expense: number | null }
export type Profile = {
  id: string
  name: string
  origin: string
  database: string
  login: string
  revision: number
  mappings: Mapping[]
}
export type Journal = Choice & { type: string; inbound: Choice[]; outbound: Choice[] }
export type Catalogue = {
  company: Choice
  currency: Choice
  rounding: number
  journals: Journal[]
  income: Choice[]
  expense: Choice[]
}
export type WorkflowConfig = {
  name: string
  category: string
  connectionId: string
  company: number
  kind: EntryKind
  journal: number
  account: number
  partner: number | null
  paymentJournal: number | null
  method: number | null
  aiId: string | null
  manualExtraction?: boolean
  prompt: string
  outputFormat?: string
  attach: boolean
}
// Older workflows stored null before an AI connection was available.
export function extractionId(
  config: Pick<WorkflowConfig, 'aiId' | 'manualExtraction'>,
  active: readonly { id: string; name: string; provider: string }[],
) {
  if (config.manualExtraction) return null
  if (config.aiId) return config.aiId
  const matches = active.filter(
    (ai) => ai.provider === 'openai' && ai.name.trim().toLowerCase() === 'openai-key',
  )
  return matches.length === 1 ? matches[0]!.id : null
}

export type Workflow = {
  id: string
  revision: number
  archived: boolean
  config: WorkflowConfig
  companyName: string
  journalName: string
  accountName: string
  partnerName: string
}
export type Run = {
  id: string
  createdAt: string
  reference: string
  stage: string
  message: string
  moveId: number | null
  snapshot: { companyName: string; name: string; total: number; currency: string; partnerName: string }
}
export type SourceFile = { name: string; mime: 'image/png' | 'image/jpeg'; data: string }
export type Review = {
  partner: string
  date: string
  due: string
  reference: string
  description: string
  total: string
  currency: string
  paymentDate: string
  paymentAmount: string
}
