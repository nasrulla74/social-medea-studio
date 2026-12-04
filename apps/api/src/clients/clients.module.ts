import { ClientsOverviewService } from './clients-overview.service'
import { Module } from '@nestjs/common'

import { ClientsController } from './clients.controller'
import { ClientsRepository } from './clients.repository'
import { ClientsDirectoryService } from './clients-directory.service'
import { ClientsLifecycleService } from './clients-lifecycle.service'
import { DevelopmentGuard } from '../common/context/development.guard'

@Module({
  controllers: [ClientsController],

  providers: [
    ClientsRepository,
    ClientsDirectoryService,
    ClientsLifecycleService,
    ClientsOverviewService,
    DevelopmentGuard,
  ],

  exports: [
    ClientsRepository,
  ],
})
export class ClientsModule {}
