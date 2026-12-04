import { Module } from '@nestjs/common'

import { ClientsModule } from '../clients/clients.module'
import { ServicesModule } from '../services/services.module'

import { DevelopmentGuard } from '../common/context/development.guard'

import { AssignmentsController } from './assignments.controller'
import { SubscriptionsController } from './subscriptions.controller'

import { AssignmentsService } from './assignments.service'
import { SubscriptionsService } from './subscriptions.service'

@Module({
  imports: [
    ClientsModule,
    ServicesModule,
  ],

  controllers: [
    AssignmentsController,
    SubscriptionsController,
  ],

  providers: [
    AssignmentsService,
    SubscriptionsService,
    DevelopmentGuard,
  ],

  exports: [
    AssignmentsService,
    SubscriptionsService,
  ],
})
export class SubscriptionsModule {}
