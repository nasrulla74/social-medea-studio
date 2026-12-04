import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  ForbiddenException,
} from '@nestjs/common'

import { Observable } from 'rxjs'

import {
  workspaceStorage,
  type WorkspaceContext,
} from './workspace-context'

@Injectable()
export class WorkspaceInterceptor implements NestInterceptor {
  intercept(
    context: ExecutionContext,
    next: CallHandler
  ): Observable<unknown> {
    const request = context.switchToHttp().getRequest()

    const workspaceContext =
      request.workspaceContext as WorkspaceContext | undefined

    if (!workspaceContext) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Workspace context is missing.',
      })
    }

    return new Observable(subscriber => {
      return workspaceStorage.run(
        workspaceContext,
        () => next.handle().subscribe(subscriber)
      )
    })
  }
}
