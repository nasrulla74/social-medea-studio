import { Module } from '@nestjs/common'

import { DevelopmentGuard } from '../common/context/development.guard'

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
    DevelopmentGuard,
  ],

  exports: [
    ServicesService,
  ],
})
export class ServicesModule {}
