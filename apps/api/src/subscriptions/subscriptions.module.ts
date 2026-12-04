import { Module } from '@nestjs/common'

import { ClientsModule } from '../clients/clients.module'
import { ServicesModule } from '../services/services.module'

import { WorkspaceGuard } from '../common/context/workspace.guard'
import { WorkspaceInterceptor } from '../common/context/workspace.interceptor'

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
    WorkspaceGuard,
    WorkspaceInterceptor,
  ],

  exports: [
    AssignmentsService,
    SubscriptionsService,
  ],
})
export class SubscriptionsModule {}
