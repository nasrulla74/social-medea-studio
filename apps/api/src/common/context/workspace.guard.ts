import {
  Injectable,
  Inject,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common'

import { AuthService } from '../../auth/auth.service'
import { DatabaseService } from '../../database/database.service'

import {
  canAccessWorkspace,
  WORKSPACE_PERMISSION_KEY,
  type WorkspacePermission,
} from './workspace-permissions'
import type { WorkspaceContext } from './workspace-context'

@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(
    @Inject(AuthService)
    private readonly auth: AuthService,

    @Inject(DatabaseService)
    private readonly database: DatabaseService
  ) {}

  async canActivate(
    context: ExecutionContext
  ): Promise<boolean> {
    const request = context.switchToHttp().getRequest()

    const claims = await this.auth.authenticate(
      request.headers.authorization
    )

    const workspaceId =
      request.headers['x-workspace-id']

    if (
      typeof workspaceId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(workspaceId)
    ) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'A valid workspace ID is required.',
      })
    }

    const membership =
      await this.database.workspaceMembership.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId,
            userId: claims.sub,
          },
        },
        select: {
          role: true,
          isActive: true,
          workspace: {
            select: { isActive: true },
          },
          user: {
            select: { isActive: true },
          },
        },
      })

    if (
      !membership ||
      !membership.isActive ||
      !membership.workspace.isActive ||
      !membership.user.isActive
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Workspace access denied.',
      })
    }

    if (
      !canAccessWorkspace(
        membership.role,
        Reflect.getMetadata(
          WORKSPACE_PERMISSION_KEY,
          context.getHandler()
        ) as WorkspacePermission | undefined
      )
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Insufficient workspace permissions.',
      })
    }

    const workspaceContext: WorkspaceContext = Object.freeze({
      workspaceId,
      userId: claims.sub,
      role: membership.role,
    })

    request.workspaceContext = workspaceContext

    return true
  }
}
