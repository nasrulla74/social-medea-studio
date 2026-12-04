let activeWorkspaceId: string | null = null

export function setActiveWorkspaceId(
  id: string | null
): void {
  activeWorkspaceId = id
}

export function getActiveWorkspaceId(): string {
  if (!activeWorkspaceId) {
    throw new Error('No active workspace.')
  }

  return activeWorkspaceId
}
