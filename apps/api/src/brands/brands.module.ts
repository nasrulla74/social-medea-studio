import { Module } from '@nestjs/common'

import { ClientsModule } from '../clients/clients.module'
import { WorkspaceGuard } from '../common/context/workspace.guard'
import { WorkspaceInterceptor } from '../common/context/workspace.interceptor'
import { BrandsController, StudioController } from './brands.controller'
import { BrandsService } from './brands.service'

@Module({
  imports: [ClientsModule],
  controllers: [BrandsController, StudioController],

  providers: [
    BrandsService,
    WorkspaceGuard,
    WorkspaceInterceptor,
  ],

  exports: [BrandsService],
})
export class BrandsModule {}
