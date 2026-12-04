import {
  Injectable,
  Inject,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common'

import { DatabaseService } from '../../database/database.service'

export const DEVELOPMENT_WORKSPACE_ID =
  'workspace-demo-001'

export const DEVELOPMENT_USER_ID =
  'user-demo-001'

@Injectable()
export class DevelopmentGuard implements CanActivate {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService
  ) {}

  async canActivate(
    context: ExecutionContext
  ): Promise<boolean> {
    const request = context.switchToHttp().getRequest()

    const address = request.socket.remoteAddress

    if (
      process.env.ENABLE_DEVELOPMENT_API !== 'true' ||
      process.env.NODE_ENV !== 'development' ||
      process.env.HOST !== '127.0.0.1' ||
      !['127.0.0.1', '::1', '::ffff:127.0.0.1']
        .includes(address)
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Development API access is disabled.',
      })
    }

    const origin = request.headers.origin

    if (
      origin !== undefined &&
      (
        ![
          'http://localhost:5173',
          'http://127.0.0.1:5173',
        ].includes(origin) ||
        request.headers['x-social-medea-client'] !== 'desktop'
      )
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Unauthorized desktop application origin.',
      })
    }

    const membership =
      await this.database.workspaceMembership.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId: DEVELOPMENT_WORKSPACE_ID,
            userId: DEVELOPMENT_USER_ID,
          },
        },
        include: {
          workspace: true,
          user: true,
        },
      })

    if (
      !membership ||
      !membership.isActive ||
      !membership.workspace.isActive ||
      !membership.user.isActive ||
      !['owner', 'admin'].includes(membership.role)
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Development workspace access denied.',
      })
    }

    return true
  }
}
