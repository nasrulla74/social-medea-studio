import {
  applyDecorators,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common'

import { WorkspaceGuard } from './workspace.guard'
import { WorkspaceInterceptor } from './workspace.interceptor'

export function WorkspaceAccess() {
  return applyDecorators(
    UseGuards(WorkspaceGuard),
    UseInterceptors(WorkspaceInterceptor)
  )
}
