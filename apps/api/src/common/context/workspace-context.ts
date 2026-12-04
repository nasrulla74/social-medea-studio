import { AsyncLocalStorage } from 'node:async_hooks'
import { ForbiddenException } from '@nestjs/common'
import type { WorkspaceRole } from '@social-medea/database'

export interface WorkspaceContext {
  readonly workspaceId: string
  readonly userId: string
  readonly role: WorkspaceRole
}

export const workspaceStorage =
  new AsyncLocalStorage<WorkspaceContext>()

export function getWorkspaceContext(): WorkspaceContext {
  const context = workspaceStorage.getStore()

  if (!context) {
    throw new ForbiddenException({
      code: 'FORBIDDEN',
      message: 'Authenticated workspace context is required.',
    })
  }

  return context
}

export function getWorkspaceId(): string {
  return getWorkspaceContext().workspaceId
}

export function getUserId(): string {
  return getWorkspaceContext().userId
}
