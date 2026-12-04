import type { WorkspaceRole } from '@social-medea/database'

export function canAccessWorkspace(
  role: WorkspaceRole,
  method: string,
  path: string
): boolean {
  const knownRoles: WorkspaceRole[] = [
    'owner',
    'admin',
    'manager',
    'member',
    'viewer',
  ]

  if (!knownRoles.includes(role)) {
    return false
  }

  if (['GET', 'HEAD'].includes(method)) {
    return true
  }

  if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
    return false
  }

  if (role === 'owner' || role === 'admin') {
    return true
  }

  if (role !== 'manager') {
    return false
  }

  const normalizedPath = path.replace(/\/+$/, '')

  if (
    /\/(archive|restore)$/.test(normalizedPath) ||
    method === 'DELETE'
  ) {
    return false
  }

  // Catalogue management is restricted to administrators.
  if (
    /^\/api\/v1\/(services|service-packages)(\/|$)/
      .test(normalizedPath)
  ) {
    return false
  }

  return true
}
