import { SetMetadata } from '@nestjs/common'
import type { WorkspaceRole } from '@social-medea/database'

export type WorkspacePermission =
  | 'read'
  | 'write'
  | 'admin'
  | 'owner'

export const WORKSPACE_PERMISSION_KEY =
  'social-medea:workspace-permission'

export function WorkspacePermission(
  permission: WorkspacePermission
) {
  return SetMetadata(
    WORKSPACE_PERMISSION_KEY,
    permission
  )
}

const permissions: Record<
  WorkspaceRole,
  readonly WorkspacePermission[]
> = {
  owner: ['read', 'write', 'admin', 'owner'],
  admin: ['read', 'write', 'admin'],
  manager: ['read', 'write'],
  member: ['read'],
  viewer: ['read'],
}

export function canAccessWorkspace(
  role: WorkspaceRole,
  permission: WorkspacePermission | undefined
): boolean {
  if (!permission) return false

  return permissions[role]?.includes(permission) === true
}
