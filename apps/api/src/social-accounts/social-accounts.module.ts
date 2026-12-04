import { Module } from '@nestjs/common'

import { ClientsModule } from '../clients/clients.module'
import { BrandsModule } from '../brands/brands.module'

import { DevelopmentGuard } from '../common/context/development.guard'
import { SocialAccountsController } from './social-accounts.controller'
import { SocialAccountsService } from './social-accounts.service'

@Module({
  imports: [
    ClientsModule,
    BrandsModule,
  ],

  controllers: [
    SocialAccountsController,
  ],

  providers: [
    SocialAccountsService,
    DevelopmentGuard,
  ],

  exports: [
    SocialAccountsService,
  ],
})
export class SocialAccountsModule {}
