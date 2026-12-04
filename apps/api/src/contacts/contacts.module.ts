import { Module } from '@nestjs/common'

import { ClientsModule } from '../clients/clients.module'
import { WorkspaceGuard } from '../common/context/workspace.guard'
import { WorkspaceInterceptor } from '../common/context/workspace.interceptor'

import { ContactsController } from './contacts.controller'
import { ContactsService } from './contacts.service'

@Module({
  imports: [ClientsModule],

  controllers: [ContactsController],

  providers: [
    ContactsService,
    WorkspaceGuard,
    WorkspaceInterceptor,
  ],

  exports: [ContactsService],
})
export class ContactsModule {}
