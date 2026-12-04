import { Module } from '@nestjs/common'

import { ClientsModule } from '../clients/clients.module'
import { BrandsModule } from '../brands/brands.module'

import { WorkspaceGuard } from '../common/context/workspace.guard'
import { WorkspaceInterceptor } from '../common/context/workspace.interceptor'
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
    WorkspaceGuard,
    WorkspaceInterceptor,
  ],

  exports: [
    SocialAccountsService,
  ],
})
export class SocialAccountsModule {}
