import { ClientsOverviewService } from './clients-overview.service'
import { Module } from '@nestjs/common'

import { ClientsController } from './clients.controller'
import { ClientsRepository } from './clients.repository'
import { ClientsDirectoryService } from './clients-directory.service'
import { ClientsLifecycleService } from './clients-lifecycle.service'
import { WorkspaceGuard } from '../common/context/workspace.guard'
import { WorkspaceInterceptor } from '../common/context/workspace.interceptor'

@Module({
  controllers: [ClientsController],

  providers: [
    ClientsRepository,
    ClientsDirectoryService,
    ClientsLifecycleService,
    ClientsOverviewService,
    WorkspaceGuard,
    WorkspaceInterceptor,
  ],

  exports: [
    ClientsRepository,
  ],
})
export class ClientsModule {}
