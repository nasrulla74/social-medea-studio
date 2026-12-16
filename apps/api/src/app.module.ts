import { NexusGatewayController } from './gateway/nexus-gateway.controller'
import { TeamController } from './team.controller'
import { DashboardController } from './dashboard.controller'
import { BillingController } from './billing.controller'
import { AnalyticsController } from './analytics/analytics.controller'
import { CampaignController } from './content/campaign.controller'
import { MetaController, CallbackController } from './meta/meta.controller'
import { MetaWorker } from './meta/worker'
import { CalendarController } from './content/calendar.controller'
import { ContentController } from './content/content.controller'
import { MediaController } from './media/media.controller'
import { WorkflowsController } from './workflows/workflows.controller'
import { ServerVaultController } from './server-vault.controller'
import { AuthModule } from './auth/auth.module'
import { SubscriptionsModule } from './subscriptions/subscriptions.module'
import { ServicesModule } from './services/services.module'
import { SocialAccountsModule } from './social-accounts/social-accounts.module'
import { BrandsModule } from './brands/brands.module'
import { ContactsModule } from './contacts/contacts.module'
import { Module } from '@nestjs/common'

import { DatabaseModule } from './database/database.module'
import { HealthController } from './health/health.controller'
import { ClientsModule } from './clients/clients.module'

import { AiModule } from './ai/ai.module'

@Module({
  imports: [
    DatabaseModule,
    AiModule,
    AuthModule,
    ClientsModule,
    ContactsModule,
    BrandsModule,
    SocialAccountsModule,
    ServicesModule,
    SubscriptionsModule,
  ],
  providers: [MetaWorker],
  controllers: [NexusGatewayController, TeamController, DashboardController, BillingController, AnalyticsController, CampaignController, CallbackController, MetaController, CalendarController, ContentController, MediaController, WorkflowsController, HealthController, ServerVaultController],
})
export class AppModule {}
