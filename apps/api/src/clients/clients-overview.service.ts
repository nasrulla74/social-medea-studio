import {
  Injectable,
  Inject,
} from '@nestjs/common'

import type {
  ClientOverview,
  BrandDirectoryItem,
  BrandVisualIdentity,
  SocialAccountSummary,
  SocialAccountStats,
  ClientServiceSummary,
} from '@social-medea/shared-types'

import { DatabaseService } from '../database/database.service'
import { ClientsRepository } from './clients.repository'
import { mapClient } from './clients.mapper'
import { mapContactSummary } from '../contacts/contacts.mapper'

import {
  DEVELOPMENT_WORKSPACE_ID as workspaceId,
} from '../common/context/development.guard'

@Injectable()
export class ClientsOverviewService {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,

    @Inject(ClientsRepository)
    private readonly clients: ClientsRepository
  ) {}

  async get(clientId: string): Promise<ClientOverview> {
    return this.database.$transaction(async tx => {
      const client = await this.clients.find(
        clientId, tx
      )

      const where = {
        workspaceId,
        clientId,
        archivedAt: null,
      }

      const [
        contacts,
        brands,
        accounts,
        services,
        activeSubscriptions,
      ] = await Promise.all([
        tx.clientContact.findMany({ where }),

        tx.brand.findMany({
          where,
          orderBy: [
            { updatedAt: 'desc' },
            { id: 'asc' },
          ],
          include: {
            _count: {
              select: {
                socialAccounts: {
                  where: { archivedAt: null },
                },
              },
            },
          },
        }),

        tx.socialAccount.findMany({
          where,
          orderBy: [
            { updatedAt: 'desc' },
            { id: 'asc' },
          ],
        }),

        tx.clientService.findMany({
          where: {
            ...where,
            status: 'active',
          },
          orderBy: { name: 'asc' },
        }),

        tx.clientSubscription.count({
          where: {
            ...where,
            status: 'active',
          },
        }),
      ])

      const primaryContact = contacts.find(
        contact => contact.isPrimary && contact.isActive
      )

      const brandItems: BrandDirectoryItem[] =
        brands.map(brand => {
          const identity = brand.visualIdentity as
            BrandVisualIdentity | null

          return {
            id: brand.id,
            workspaceId: brand.workspaceId,
            clientId: brand.clientId,
            code: brand.code,
            name: brand.name,
            tagline: brand.tagline,
            industry: brand.industry as BrandDirectoryItem['industry'],
            status: brand.status,
            website: brand.website,
            isPrimary: brand.isPrimary,
            updatedAt: brand.updatedAt.toISOString(),

            logoUrl: identity?.logos?.primaryUrl ?? null,

            socialAccountCount:
              brand._count.socialAccounts,
          }
        })

      const socialItems: SocialAccountSummary[] =
        accounts.slice(0, 5).map(account => {
          const stats = account.stats as
            SocialAccountStats | null

          return {
            id: account.id,
            workspaceId: account.workspaceId,
            clientId: account.clientId,
            brandId: account.brandId,
            platform: account.platform,
            accountType: account.accountType,
            displayName: account.displayName,
            username: account.username,
            profileUrl: account.profileUrl,
            avatarUrl: account.avatarUrl,
            publishingEnabled: account.publishingEnabled,
            requiresApproval: account.requiresApproval,
            isActive: account.isActive,
            updatedAt: account.updatedAt.toISOString(),

            connectionStatus: account.connectionStatus,
            provider: account.provider,

            followerCount: stats?.followerCount ?? null,
            subscriberCount: stats?.subscriberCount ?? null,
          }
        })

      const serviceItems: ClientServiceSummary[] =
        services.map(service => ({
          id: service.id,
          clientId: service.clientId,
          brandId: service.brandId,
          serviceId: service.serviceId,
          subscriptionId: service.subscriptionId,
          name: service.name,

          category:
            service.category as ClientServiceSummary['category'],

          status:
            service.status as ClientServiceSummary['status'],

          price: {
            amount: service.price.toFixed(2),
            currencyCode: service.currencyCode,
          },

          billingCycle: service.billingCycle,

          startDate:
            service.startDate?.toISOString().slice(0, 10)
            ?? null,

          endDate:
            service.endDate?.toISOString().slice(0, 10)
            ?? null,
        }))

      return {
        client: mapClient(client),

        counts: {
          contacts: contacts.length,
          brands: brands.length,
          socialAccounts: accounts.length,
          activeServices: services.length,
          activeSubscriptions,
        },

        primaryContact: primaryContact
          ? mapContactSummary(primaryContact)
          : null,

        primaryBrand:
          brandItems.find(brand => brand.isPrimary)
          ?? null,

        recentBrands: brandItems.slice(0, 5),
        recentSocialAccounts: socialItems,
        activeServices: serviceItems,
      }
    }, {
      isolationLevel: 'RepeatableRead',
    })
  }
}
