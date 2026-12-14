import type {
  Brand as DatabaseBrand,
} from '@social-medea/database'

import type {
  Brand,
} from '@social-medea/shared-types'

export function mapBrand(record: DatabaseBrand): Brand {
  // Long reference documents are loaded only by the knowledge editor.
  const guidelines = record.contentGuidelines ? { ...record.contentGuidelines as Record<string,unknown> } : null
  if (guidelines) delete guidelines.knowledge
  return {
    ...record,

    industry: record.industry as Brand['industry'],

    visualIdentity:
      record.visualIdentity as Brand['visualIdentity'],

    voice:
      record.voice as Brand['voice'],

    audiences:
      record.audiences as unknown as Brand['audiences'],

    contentGuidelines:
      guidelines as unknown as Brand['contentGuidelines'],

    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    archivedAt: record.archivedAt?.toISOString() ?? null,
  }
}
