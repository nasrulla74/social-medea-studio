import { Global, Module } from '@nestjs/common'

import { DatabaseService } from './database.service'
import { WorkspaceCounterService } from './workspace-counter.service'

@Global()
@Module({
  providers: [
    DatabaseService,
    WorkspaceCounterService,
  ],
  exports: [
    DatabaseService,
    WorkspaceCounterService,
  ],
})
export class DatabaseModule {}
