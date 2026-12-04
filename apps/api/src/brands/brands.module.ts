import { Module } from '@nestjs/common'

import { ClientsModule } from '../clients/clients.module'
import { DevelopmentGuard } from '../common/context/development.guard'
import { BrandsController } from './brands.controller'
import { BrandsService } from './brands.service'

@Module({
  imports: [ClientsModule],
  controllers: [BrandsController],

  providers: [
    BrandsService,
    DevelopmentGuard,
  ],

  exports: [BrandsService],
})
export class BrandsModule {}
