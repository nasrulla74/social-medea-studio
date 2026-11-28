import type {
  AuditableEntity,
  ArchivableEntity,
} from '@social-medea/shared-types'

export const MOCK_WORKSPACE_ID = 'workspace-demo-001'

export const MOCK_ADMIN_ID = 'user-demo-001'

export const MOCK_TIMESTAMP = '2026-11-01T09:00:00.000Z'

export const MOCK_ACCOUNT_MANAGERS = [
  { id: 'user-demo-001', name: 'Agency Admin' },
  { id: 'user-demo-002', name: 'Account Manager A' },
  { id: 'user-demo-003', name: 'Account Manager B' },
] as const

export const MOCK_REGIONAL_DEFAULTS = {
  currencyCode: 'MVR',
  timezone: 'Indian/Maldives',
  languageCode: 'en',
} as const

export function createMockId(
  prefix: string,
  number: number
): string {
  return `${prefix}-demo-${String(number).padStart(3, '0')}`
}

export function createMockEntity(
  id: string,
  archived = false
): AuditableEntity & ArchivableEntity {
  return {
    id,
    workspaceId: MOCK_WORKSPACE_ID,

    createdAt: MOCK_TIMESTAMP,
    updatedAt: MOCK_TIMESTAMP,

    createdBy: MOCK_ADMIN_ID,
    updatedBy: MOCK_ADMIN_ID,

    archivedAt: archived ? MOCK_TIMESTAMP : null,
    archivedBy: archived ? MOCK_ADMIN_ID : null,
  }
}
