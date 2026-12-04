import { Module } from '@nestjs/common'

import { ClientsModule } from '../clients/clients.module'
import { DevelopmentGuard } from '../common/context/development.guard'

import { ContactsController } from './contacts.controller'
import { ContactsService } from './contacts.service'

@Module({
  imports: [ClientsModule],

  controllers: [ContactsController],

  providers: [
    ContactsService,
    DevelopmentGuard,
  ],

  exports: [ContactsService],
})
export class ContactsModule {}
