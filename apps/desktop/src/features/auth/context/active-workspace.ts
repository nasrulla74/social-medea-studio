let activeWorkspaceId: string | null = null
let workspaceRevision = 0

export function setActiveWorkspaceId(
  id: string | null
): void {
  activeWorkspaceId = id
  workspaceRevision += 1
}

export function getActiveWorkspaceId(): string {
  if (!activeWorkspaceId) {
    throw new Error('No active workspace.')
  }

  return activeWorkspaceId
}

export function getWorkspaceRevision(): number {
  return workspaceRevision
}

export function isCurrentWorkspace(
  id: string,
  revision: number
): boolean {
  return activeWorkspaceId === id &&
    workspaceRevision === revision
}
