import { Module } from '@nestjs/common'

import { WorkspaceGuard } from '../common/context/workspace.guard'
import { WorkspaceInterceptor } from '../common/context/workspace.interceptor'

import {
  ServicesController,
  ServicePackagesController,
} from './services.controller'

import { ServicesService } from './services.service'

@Module({
  controllers: [
    ServicesController,
    ServicePackagesController,
  ],

  providers: [
    ServicesService,
    WorkspaceGuard,
    WorkspaceInterceptor,
  ],

  exports: [
    ServicesService,
  ],
})
export class ServicesModule {}
