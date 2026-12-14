import {
  createDefaultSocialCapabilities as defaultAccountCapabilities,
  type SocialAccount as ManagedSocialAccount,
} from '@social-medea/shared-types'

import {
  socialAccountSchema,
  type SocialAccountRequest,
} from '../schemas/social-account.schema'

import type { Brand } from '@social-medea/shared-types'
import { brandSchema, type BrandRequest } from '../schemas/brand.schema'

import type {
  Service,
  ServicePackage,
  ClientService as ClientServiceRecord,
  ClientSubscription,
} from '@social-medea/shared-types'

import type {
  ServiceRequest,
  ServicePackageRequest,
  ClientServiceRequest,
  SubscriptionRequest,
} from '../schemas/service-management.schema'

import { ServiceManagementRepository } from './service-management.repository'

import type {
  ClientContact,
} from '@social-medea/shared-types'

import {
  contactSchema,
} from '../schemas/contact.schema'

import type {
  CreateContactRequest,
  UpdateContactRequest,
} from '../schemas/contact.schema'

import { z } from 'zod'

import {
  DEFAULT_CLIENT_STATUS,
  DEFAULT_CLIENT_TYPE,
} from '@social-medea/shared-types'

import type {
  EntityId,
  Client,
  ClientOverview,
  ClientListQuery,
  ClientContactSummary,
  BrandDirectoryItem,
  SocialAccountSummary,
  ClientServiceSummary,
  CreateClientRequest,
  UpdateClientRequest,
  UpdateClientStatusRequest,
  ArchiveClientRequest,
  RestoreClientRequest,
} from '@social-medea/shared-types'

import {
  MOCK_CLIENTS,
  MOCK_CONTACTS,
  MOCK_BRANDS,
  MOCK_CLIENT_SERVICES,
  MOCK_SOCIAL_ACCOUNTS,
  MOCK_WORKSPACE_ID,
  MOCK_ADMIN_ID,
  MOCK_REGIONAL_DEFAULTS,
  MOCK_ACCOUNT_MANAGERS,
} from '../mocks'

import {
  createClientSchema,
  updateClientSchema,
  updateClientStatusSchema,
  archiveClientSchema,
  restoreClientSchema,
  clientListQuerySchema,
} from '../schemas'

import {
  queryClientDirectory,
} from '../utils/client-directory.utils'

import type {
  ClientRelations,
} from '../utils/client-directory.utils'

import {
  calculateClientStatistics,
} from '../utils/client-statistics.utils'

import type {
  ClientService,
} from './client-service.interface'

import {
  ClientServiceError,
} from './client-service.error'

export class MockClientService implements ClientService {
  private readonly clients =
    structuredClone(MOCK_CLIENTS)

  private readonly relations: ClientRelations = {
    contacts: structuredClone(MOCK_CONTACTS),
    brands: structuredClone(MOCK_BRANDS),
    services: structuredClone(MOCK_CLIENT_SERVICES),
    socialAccounts: structuredClone(MOCK_SOCIAL_ACCOUNTS),
  }

  private readonly serviceManagement =
    new ServiceManagementRepository(this.relations.services)

  private nextClientNumber =
    Math.max(
      0,
      ...MOCK_CLIENTS.map(
        (client) => Number(client.code.split('-')[1])
      )
    ) + 1

  private validate<T extends z.ZodType>(
    schema: T,
    input: unknown
  ): z.output<T> {
    const result = schema.safeParse(input)

    if (!result.success) {
      throw new ClientServiceError(
        'VALIDATION_ERROR',
        'Please correct the invalid fields.',
        result.error.issues.map((issue) => ({
          field: issue.path.map(String).join('.'),
          code: issue.code,
          message: issue.message,
        }))
      )
    }

    return result.data
  }

  private findClient(id: EntityId): Client {
    const client = this.clients.find(
      (item) =>
        item.id === id &&
        item.workspaceId === MOCK_WORKSPACE_ID
    )

    if (!client) {
      throw new ClientServiceError(
        'NOT_FOUND',
        'Client could not be found.'
      )
    }

    return client
  }

  private ensureNotArchived(client: Client): void {
    if (client.status === 'archived') {
      throw new ClientServiceError(
        'RESOURCE_ARCHIVED',
        'Restore this client before making changes.'
      )
    }
  }

  private validateAccountManager(
    id: string | null | undefined
  ): void {
    if (
      id !== null &&
      id !== undefined &&
      !MOCK_ACCOUNT_MANAGERS.some(
        (manager) => manager.id === id
      )
    ) {
      throw new ClientServiceError(
        'VALIDATION_ERROR',
        'Invalid account manager.',
        [
          {
            field: 'accountManagerId',
            code: 'invalid_reference',
            message: 'Select a valid account manager.',
          },
        ]
      )
    }
  }

  private touch(client: Client): void {
    client.updatedAt = new Date().toISOString()
    client.updatedBy = MOCK_ADMIN_ID
  }

  async list(query: ClientListQuery = {}) {
    const validated = this.validate(
      clientListQuerySchema,
      query
    )

    return structuredClone(
      queryClientDirectory(
        this.clients,
        this.relations,
        validated
      )
    )
  }

  async getById(id: EntityId): Promise<Client> {
    return structuredClone(this.findClient(id))
  }

  async getStatistics() {
    return calculateClientStatistics(
      this.clients,
      this.relations
    )
  }

  async create(
    request: CreateClientRequest
  ): Promise<Client> {
    const data = this.validate(
      createClientSchema,
      request
    )

    this.validateAccountManager(
      data.accountManagerId
    )

    const timestamp = new Date().toISOString()

    const client: Client = {
      id: crypto.randomUUID(),

      workspaceId: MOCK_WORKSPACE_ID,

      code: `CL-${String(
        this.nextClientNumber++
      ).padStart(5, '0')}`,

      createdAt: timestamp,
      updatedAt: timestamp,

      createdBy: MOCK_ADMIN_ID,
      updatedBy: MOCK_ADMIN_ID,

      archivedAt: null,
      archivedBy: null,

      name: data.name,
      legalName: data.legalName ?? null,
      logoUrl: data.logoUrl ?? null,

      type: data.type ?? DEFAULT_CLIENT_TYPE,
      industry: data.industry ?? null,
      status: DEFAULT_CLIENT_STATUS,

      registrationNumber:
        data.registrationNumber ?? null,

      taxNumber: data.taxNumber ?? null,
      description: data.description ?? null,

      email: data.email ?? null,
      phone: data.phone ?? null,
      website: data.website ?? null,

      address: data.address ?? null,

      currencyCode:
        data.currencyCode ??
        MOCK_REGIONAL_DEFAULTS.currencyCode,

      timezone:
        data.timezone ??
        MOCK_REGIONAL_DEFAULTS.timezone,

      languageCode:
        data.languageCode ??
        MOCK_REGIONAL_DEFAULTS.languageCode,

      accountManagerId:
        data.accountManagerId ?? null,

      onboardingDate:
        data.onboardingDate ?? null,

      tags: data.tags ?? [],
    }

    this.clients.push(client)

    return structuredClone(client)
  }

  async update(
    id: EntityId,
    request: UpdateClientRequest
  ): Promise<Client> {
    const client = this.findClient(id)

    this.ensureNotArchived(client)

    const data = this.validate(
      updateClientSchema,
      request
    )

    this.validateAccountManager(
      data.accountManagerId
    )

    const changes = Object.fromEntries(
      Object.entries(data).filter(
        ([, value]) => value !== undefined
      )
    )

    Object.assign(client, changes)

    this.touch(client)

    return structuredClone(client)
  }

  async updateStatus(
    id: EntityId,
    request: UpdateClientStatusRequest
  ): Promise<Client> {
    const client = this.findClient(id)

    this.ensureNotArchived(client)

    const data = this.validate(
      updateClientStatusSchema,
      request
    )

    client.status = data.status

    this.touch(client)

    return structuredClone(client)
  }

  async archive(
    id: EntityId,
    request: ArchiveClientRequest = {}
  ): Promise<Client> {
    const client = this.findClient(id)

    this.validate(archiveClientSchema, request)

    if (client.status === 'archived') {
      return structuredClone(client)
    }

    client.status = 'archived'
    client.archivedAt = new Date().toISOString()
    client.archivedBy = MOCK_ADMIN_ID

    this.touch(client)

    return structuredClone(client)
  }

  async restore(
    id: EntityId,
    request: RestoreClientRequest
  ): Promise<Client> {
    const client = this.findClient(id)

    if (client.status !== 'archived') {
      throw new ClientServiceError(
        'INVALID_STATUS_TRANSITION',
        'Only archived clients can be restored.'
      )
    }

    const data = this.validate(
      restoreClientSchema,
      request
    )

    client.status = data.status
    client.archivedAt = null
    client.archivedBy = null

    this.touch(client)

    return structuredClone(client)
  }


  private findContact(
    clientId: EntityId,
    contactId: EntityId
  ): ClientContact {
    this.findClient(clientId)

    const contact = this.relations.contacts.find(
      (item) =>
        item.id === contactId &&
        item.clientId === clientId &&
        item.workspaceId === MOCK_WORKSPACE_ID
    )

    if (!contact) {
      throw new ClientServiceError(
        'NOT_FOUND',
        'Contact could not be found.'
      )
    }

    return contact
  }

  private ensureContactNotArchived(
    contact: ClientContact
  ): void {
    if (contact.archivedAt !== null) {
      throw new ClientServiceError(
        'RESOURCE_ARCHIVED',
        'Restore this contact before making changes.'
      )
    }
  }

  private touchContact(
    contact: ClientContact
  ): void {
    contact.updatedAt = new Date().toISOString()
    contact.updatedBy = MOCK_ADMIN_ID
  }

  private assignPrimaryContact(
    contact: ClientContact
  ): void {
    if (
      !contact.isActive ||
      contact.archivedAt !== null
    ) {
      throw new ClientServiceError(
        'INVALID_STATUS_TRANSITION',
        'Only active contacts can be primary contacts.'
      )
    }

    for (const item of this.relations.contacts) {
      if (
        item.clientId === contact.clientId &&
        item.workspaceId === contact.workspaceId &&
        item.id !== contact.id &&
        item.isPrimary
      ) {
        item.isPrimary = false
        this.touchContact(item)
      }
    }

    contact.isPrimary = true
    this.touchContact(contact)
  }

  async listContacts(
    clientId: EntityId,
    includeArchived = false
  ): Promise<ClientContact[]> {
    this.findClient(clientId)

    const contacts = this.relations.contacts
      .filter(
        (item) =>
          item.clientId === clientId &&
          item.workspaceId === MOCK_WORKSPACE_ID &&
          (
            includeArchived ||
            item.archivedAt === null
          )
      )
      .sort((a, b) => {
        if (a.isPrimary !== b.isPrimary) {
          return a.isPrimary ? -1 : 1
        }

        return (
          a.firstName.localeCompare(
            b.firstName,
            'en',
            { sensitivity: 'base' }
          ) ||
          (a.lastName ?? '').localeCompare(
            b.lastName ?? ''
          ) ||
          a.id.localeCompare(b.id)
        )
      })

    return structuredClone(contacts)
  }

  async getContact(
    clientId: EntityId,
    contactId: EntityId
  ): Promise<ClientContact> {
    return structuredClone(
      this.findContact(clientId, contactId)
    )
  }

  async createContact(
    clientId: EntityId,
    request: CreateContactRequest
  ): Promise<ClientContact> {
    const client = this.findClient(clientId)

    this.ensureNotArchived(client)

    const data = this.validate(
      contactSchema,
      request
    )

    const timestamp = new Date().toISOString()

    const contact: ClientContact = {
      ...data,

      id: crypto.randomUUID(),
      workspaceId: MOCK_WORKSPACE_ID,
      clientId,

      createdAt: timestamp,
      updatedAt: timestamp,

      createdBy: MOCK_ADMIN_ID,
      updatedBy: MOCK_ADMIN_ID,

      archivedAt: null,
      archivedBy: null,
    }

    if (contact.isPrimary) {
      this.assignPrimaryContact(contact)
    }

    this.relations.contacts.push(contact)

    return structuredClone(contact)
  }

  async updateContact(
    clientId: EntityId,
    contactId: EntityId,
    request: UpdateContactRequest
  ): Promise<ClientContact> {
    const client = this.findClient(clientId)

    this.ensureNotArchived(client)

    const contact = this.findContact(
      clientId,
      contactId
    )

    this.ensureContactNotArchived(contact)

    const data = this.validate(
      contactSchema,
      request
    )

    Object.assign(contact, data)

    if (contact.isPrimary) {
      this.assignPrimaryContact(contact)
    }

    this.touchContact(contact)

    return structuredClone(contact)
  }

  async setPrimaryContact(
    clientId: EntityId,
    contactId: EntityId
  ): Promise<ClientContact> {
    this.ensureNotArchived(
      this.findClient(clientId)
    )

    const contact = this.findContact(
      clientId,
      contactId
    )

    this.ensureContactNotArchived(contact)
    this.assignPrimaryContact(contact)

    return structuredClone(contact)
  }

  async setContactActive(
    clientId: EntityId,
    contactId: EntityId,
    isActive: boolean
  ): Promise<ClientContact> {
    this.ensureNotArchived(
      this.findClient(clientId)
    )

    const contact = this.findContact(
      clientId,
      contactId
    )

    this.ensureContactNotArchived(contact)

    contact.isActive = this.validate(
      z.boolean(),
      isActive
    )

    if (!contact.isActive) {
      contact.isPrimary = false
    }

    this.touchContact(contact)

    return structuredClone(contact)
  }

  async archiveContact(
    clientId: EntityId,
    contactId: EntityId
  ): Promise<ClientContact> {
    this.ensureNotArchived(
      this.findClient(clientId)
    )

    const contact = this.findContact(
      clientId,
      contactId
    )

    if (contact.archivedAt !== null) {
      return structuredClone(contact)
    }

    contact.archivedAt = new Date().toISOString()
    contact.archivedBy = MOCK_ADMIN_ID

    contact.isActive = false
    contact.isPrimary = false

    this.touchContact(contact)

    return structuredClone(contact)
  }

  async restoreContact(
    clientId: EntityId,
    contactId: EntityId
  ): Promise<ClientContact> {
    this.ensureNotArchived(
      this.findClient(clientId)
    )

    const contact = this.findContact(
      clientId,
      contactId
    )

    if (contact.archivedAt === null) {
      throw new ClientServiceError(
        'INVALID_STATUS_TRANSITION',
        'Only archived contacts can be restored.'
      )
    }

    contact.archivedAt = null
    contact.archivedBy = null

    contact.isActive = false
    contact.isPrimary = false

    this.touchContact(contact)

    return structuredClone(contact)
  }


  async listServiceCatalogue(includeArchived = false): Promise<Service[]> {
    return this.serviceManagement.listServices(includeArchived)
  }

  async saveCatalogueService(request: ServiceRequest, id?: EntityId): Promise<Service> {
    return this.serviceManagement.saveService(request, id)
  }

  async archiveCatalogueService(id: EntityId, archived: boolean): Promise<Service> {
    return this.serviceManagement.archiveService(id, archived)
  }

  async listServicePackages(includeArchived = false): Promise<ServicePackage[]> {
    return this.serviceManagement.listPackages(includeArchived)
  }

  async saveServicePackage(request: ServicePackageRequest, id?: EntityId): Promise<ServicePackage> {
    return this.serviceManagement.savePackage(request, id)
  }

  async archiveServicePackage(id: EntityId, archived: boolean): Promise<ServicePackage> {
    return this.serviceManagement.archivePackage(id, archived)
  }

  async listClientServices(clientId: EntityId, includeArchived = false): Promise<ClientServiceRecord[]> {
    this.findClient(clientId)
    return this.serviceManagement.listAssignments(clientId, includeArchived)
  }

  async saveClientService(clientId: EntityId, request: ClientServiceRequest, id?: EntityId): Promise<ClientServiceRecord> {
    this.ensureNotArchived(this.findClient(clientId))

    if (request.brandId && !this.relations.brands.some(
      brand => brand.id === request.brandId &&
        brand.clientId === clientId &&
        brand.workspaceId === MOCK_WORKSPACE_ID &&
        brand.archivedAt === null
    )) {
      throw new ClientServiceError(
        'VALIDATION_ERROR',
        'Select a valid brand for this client.'
      )
    }

    this.validateAccountManager(request.assignedTo)

    return this.serviceManagement.saveAssignment(clientId, request, id)
  }

  async archiveClientService(clientId: EntityId, id: EntityId, archived: boolean): Promise<ClientServiceRecord> {
    this.ensureNotArchived(this.findClient(clientId))
    return this.serviceManagement.archiveAssignment(clientId, id, archived)
  }

  async listClientSubscriptions(clientId: EntityId, includeArchived = false): Promise<ClientSubscription[]> {
    this.findClient(clientId)
    return this.serviceManagement.listSubscriptions(clientId, includeArchived)
  }

  async saveClientSubscription(clientId: EntityId, request: SubscriptionRequest, id?: EntityId): Promise<ClientSubscription> {
    this.ensureNotArchived(this.findClient(clientId))
    return this.serviceManagement.saveSubscription(clientId, request, id)
  }

  async archiveClientSubscription(clientId: EntityId, id: EntityId, archived: boolean): Promise<ClientSubscription> {
    this.ensureNotArchived(this.findClient(clientId))
    return this.serviceManagement.archiveSubscription(clientId, id, archived)
  }


  private findBrand(clientId: EntityId, id: EntityId): Brand {
    this.findClient(clientId)

    const brand = this.relations.brands.find(item =>
      item.clientId === clientId &&
      item.workspaceId === MOCK_WORKSPACE_ID &&
      item.id === id
    )

    if (!brand) {
      throw new ClientServiceError(
        'NOT_FOUND',
        'Brand could not be found.'
      )
    }

    return brand
  }

  async brandDirectory() {
    return this.clients.filter(c => !c.archivedAt).map(({ id, name, code }) => ({
      id, name, code, brands: this.relations.brands.filter(b => b.clientId === id),
    }))
  }

  async listBrands(
    clientId: EntityId,
    includeArchived = false
  ): Promise<Brand[]> {
    this.findClient(clientId)

    return structuredClone(
      this.relations.brands
        .filter(item =>
          item.clientId === clientId &&
          item.workspaceId === MOCK_WORKSPACE_ID &&
          (includeArchived || item.archivedAt === null)
        )
        .sort((a, b) =>
          Number(b.isPrimary) - Number(a.isPrimary) ||
          a.name.localeCompare(b.name)
        )
    )
  }

  async saveBrand(
    clientId: EntityId,
    request: BrandRequest,
    id?: EntityId
  ): Promise<Brand> {
    const client = this.findClient(clientId)
    this.ensureNotArchived(client)

    const data = this.validate(brandSchema, request)
    const existing = id ? this.findBrand(clientId, id) : null

    if (existing?.archivedAt) {
      throw new ClientServiceError(
        'RESOURCE_ARCHIVED',
        'Restore this brand before editing.'
      )
    }

    const timestamp = new Date().toISOString()

    const nextNumber = Math.max(
      0,
      ...this.relations.brands.map(
        item => Number(item.code.split('-')[1]) || 0
      )
    ) + 1

    const brand: Brand = {
      id: existing?.id ?? crypto.randomUUID(),
      workspaceId: MOCK_WORKSPACE_ID,
      clientId,
      code: existing?.code ??
        `BR-${String(nextNumber).padStart(5, '0')}`,
      name: data.name,
      tagline: data.tagline,
      description: data.description,
      industry: data.industry,
      status: data.status,
      website: data.website,
      mission: data.mission,
      vision: data.vision,
      values: [...new Set(data.values)],
      visualIdentity: {
        logos: {
          primaryUrl: data.logoUrl,
          secondaryUrl: existing?.visualIdentity?.logos.secondaryUrl ?? null,
          iconUrl: existing?.visualIdentity?.logos.iconUrl ?? null,
          lightUrl: existing?.visualIdentity?.logos.lightUrl ?? null,
          darkUrl: existing?.visualIdentity?.logos.darkUrl ?? null,
        },
        primaryColor: data.primaryColor
          ? {
              name: existing?.visualIdentity?.primaryColor?.hex === data.primaryColor
                ? existing.visualIdentity.primaryColor.name
                : 'Primary',
              hex: data.primaryColor,
            }
          : null,
        secondaryColor: data.secondaryColor
          ? {
              name: existing?.visualIdentity?.secondaryColor?.hex === data.secondaryColor
                ? existing.visualIdentity.secondaryColor.name
                : 'Secondary',
              hex: data.secondaryColor,
            }
          : null,
        accentColors: existing?.visualIdentity?.accentColors ?? [],
        typography: {
          headingFont: data.headingFont,
          bodyFont: data.bodyFont,
          accentFont: existing?.visualIdentity?.typography.accentFont ?? null,
        },
        visualStyle: data.visualStyle,
        guidelinesUrl: data.guidelinesUrl,
      },
      voice: {
        tones: [...new Set(data.tones)],
        personality: existing?.voice?.personality ?? [],
        writingStyle: data.writingStyle,
        guidelines: data.voiceGuidelines,
        preferredWords: existing?.voice?.preferredWords ?? [],
        prohibitedWords: existing?.voice?.prohibitedWords ?? [],
        exampleMessages: existing?.voice?.exampleMessages ?? [],
      },
      audiences: data.audiences ?? existing?.audiences ?? [],
      contentGuidelines: {
        contentPillars: data.contentPillars ?? existing?.contentGuidelines?.contentPillars ?? [],
        preferredTopics: data.preferredTopics ?? existing?.contentGuidelines?.preferredTopics ?? [],
        prohibitedTopics: data.prohibitedTopics ?? existing?.contentGuidelines?.prohibitedTopics ?? [],
        keywords: data.keywords ?? existing?.contentGuidelines?.keywords ?? [],
        hashtags: data.hashtags ?? existing?.contentGuidelines?.hashtags ?? [],
        contentLanguages: data.contentLanguages ?? existing?.contentGuidelines?.contentLanguages ?? [],
        callToActionExamples: existing?.contentGuidelines?.callToActionExamples ?? [],
        additionalInstructions: data.contentInstructions,
      },
      isPrimary: data.isPrimary,
      tags: [...new Set(data.tags)],
      createdAt: existing?.createdAt ?? timestamp,
      createdBy: existing ? existing.createdBy : MOCK_ADMIN_ID,
      updatedAt: timestamp,
      updatedBy: MOCK_ADMIN_ID,
      archivedAt: null,
      archivedBy: null,
    }

    if (brand.isPrimary) {
      for (const item of this.relations.brands) {
        if (
          item.clientId === clientId &&
          item.workspaceId === MOCK_WORKSPACE_ID &&
          item.id !== brand.id &&
          item.isPrimary
        ) {
          item.isPrimary = false
          item.updatedAt = timestamp
          item.updatedBy = MOCK_ADMIN_ID
        }
      }
    }

    if (existing) {
      Object.assign(existing, brand)
    } else {
      this.relations.brands.push(brand)
    }

    return structuredClone(brand)
  }

  async archiveBrand(
    clientId: EntityId,
    id: EntityId,
    archived: boolean
  ): Promise<Brand> {
    this.ensureNotArchived(this.findClient(clientId))

    const brand = this.findBrand(clientId, id)

    if (Boolean(brand.archivedAt) === archived) {
      return structuredClone(brand)
    }

    const timestamp = new Date().toISOString()

    brand.status = archived ? 'archived' : 'inactive'
    brand.archivedAt = archived ? timestamp : null
    brand.archivedBy = archived ? MOCK_ADMIN_ID : null
    brand.isPrimary = false
    brand.updatedAt = timestamp
    brand.updatedBy = MOCK_ADMIN_ID

    return structuredClone(brand)
  }


  private findSocialAccount(
    clientId: EntityId,
    id: EntityId
  ): ManagedSocialAccount {
    this.findClient(clientId)

    const account = this.relations.socialAccounts.find(item =>
      item.id === id &&
      item.clientId === clientId &&
      item.workspaceId === MOCK_WORKSPACE_ID
    )

    if (!account) {
      throw new ClientServiceError(
        'NOT_FOUND',
        'Social account could not be found.'
      )
    }

    return account
  }

  async listSocialAccounts(
    clientId: EntityId,
    includeArchived = false
  ): Promise<ManagedSocialAccount[]> {
    this.findClient(clientId)

    return structuredClone(
      this.relations.socialAccounts
        .filter(item =>
          item.clientId === clientId &&
          item.workspaceId === MOCK_WORKSPACE_ID &&
          (includeArchived || item.archivedAt === null)
        )
        .sort((a, b) =>
          a.displayName.localeCompare(b.displayName) ||
          a.platform.localeCompare(b.platform)
        )
    )
  }

  async saveSocialAccount(
    clientId: EntityId,
    request: SocialAccountRequest,
    id?: EntityId
  ): Promise<ManagedSocialAccount> {
    const client = this.findClient(clientId)
    this.ensureNotArchived(client)

    const data = this.validate(socialAccountSchema, request)
    const brand = this.findBrand(clientId, data.brandId)

    if (brand.archivedAt) {
      throw new ClientServiceError(
        'RESOURCE_ARCHIVED',
        'Restore the associated brand before managing this account.'
      )
    }

    const existing = id
      ? this.findSocialAccount(clientId, id)
      : null

    if (existing?.archivedAt) {
      throw new ClientServiceError(
        'RESOURCE_ARCHIVED',
        'Restore this account before editing.'
      )
    }

    const identityChanged = Boolean(existing && (
      existing.platform !== data.platform ||
      existing.platformAccountId !== data.platformAccountId ||
      existing.connection.provider !== data.provider ||
      existing.username !== data.username
    ))

    if (existing?.connection.status === 'connected' && identityChanged) {
      throw new ClientServiceError(
        'CONFLICT',
        'Disconnect this account through its provider before changing its identity.'
      )
    }

    if (data.platformAccountId) {
      const duplicate = this.relations.socialAccounts.some(item =>
        item.workspaceId === MOCK_WORKSPACE_ID &&
        item.id !== id &&
        item.platform === data.platform &&
        item.platformAccountId === data.platformAccountId
      )

      if (duplicate) {
        throw new ClientServiceError(
          'CONFLICT',
          'This platform account ID is already registered.'
        )
      }
    }

    const timestamp = new Date().toISOString()

    const connection = existing && !identityChanged
      ? structuredClone(existing.connection)
      : {
          provider: data.provider,
          status: 'not_connected' as const,
          connectedAt: null,
          disconnectedAt: null,
          authorizationExpiresAt: null,
          lastVerifiedAt: null,
          lastSuccessfulSyncAt: null,
          requiresReauthorization: false,
          lastErrorCode: null,
        }

    const capabilities = existing && !identityChanged
      ? structuredClone(existing.capabilities)
      : defaultAccountCapabilities()

    const publishingAllowed =
      data.isActive &&
      brand.status === 'active' &&
      client.status === 'active' &&
      connection.status === 'connected' &&
      capabilities.canPublish

    if (data.publishingEnabled && !publishingAllowed) {
      throw new ClientServiceError(
        'VALIDATION_ERROR',
        'Publishing requires an active client, brand and account with a verified connection and publishing capability.'
      )
    }

    const account: ManagedSocialAccount = {
      id: existing?.id ?? crypto.randomUUID(),
      workspaceId: MOCK_WORKSPACE_ID,
      clientId,
      brandId: data.brandId,
      platform: data.platform,
      accountType: data.accountType,
      platformAccountId: data.platformAccountId,
      displayName: data.displayName,
      username: data.username,
      profileUrl: data.profileUrl,
      avatarUrl: data.avatarUrl,
      connection,
      capabilities,
      stats: identityChanged ? null : existing?.stats ?? null,
      timezone: data.timezone,
      publishingEnabled: data.publishingEnabled,
      requiresApproval: data.requiresApproval,
      isActive: data.isActive,
      tags: data.tags,
      notes: data.notes,
      createdAt: existing?.createdAt ?? timestamp,
      createdBy: existing ? existing.createdBy : MOCK_ADMIN_ID,
      updatedAt: timestamp,
      updatedBy: MOCK_ADMIN_ID,
      archivedAt: null,
      archivedBy: null,
    }

    if (existing) {
      Object.assign(existing, account)
    } else {
      this.relations.socialAccounts.push(account)
    }

    return structuredClone(account)
  }

  async archiveSocialAccount(
    clientId: EntityId,
    id: EntityId,
    archived: boolean
  ): Promise<ManagedSocialAccount> {
    this.ensureNotArchived(this.findClient(clientId))

    const account = this.findSocialAccount(clientId, id)

    if (Boolean(account.archivedAt) === archived) {
      return structuredClone(account)
    }

    if (!archived) {
      const brand = this.findBrand(clientId, account.brandId)

      if (brand.archivedAt) {
        throw new ClientServiceError(
          'RESOURCE_ARCHIVED',
          'Restore the associated brand first.'
        )
      }
    }

    const timestamp = new Date().toISOString()

    account.archivedAt = archived ? timestamp : null
    account.archivedBy = archived ? MOCK_ADMIN_ID : null
    account.isActive = false
    account.publishingEnabled = false
    account.updatedAt = timestamp
    account.updatedBy = MOCK_ADMIN_ID

    return structuredClone(account)
  }

  async getOverview(
    id: EntityId
  ): Promise<ClientOverview> {
    const client = this.findClient(id)

    const contacts = this.relations.contacts.filter(
      (item) =>
        item.clientId === id &&
        item.archivedAt === null
    )

    const brands = this.relations.brands.filter(
      (item) =>
        item.clientId === id &&
        item.archivedAt === null
    )

    const socialAccounts =
      this.relations.socialAccounts.filter(
        (item) =>
          item.clientId === id &&
          item.archivedAt === null
      )

    const services = this.relations.services.filter(
      (item) =>
        item.clientId === id &&
        item.status === 'active' &&
        item.archivedAt === null
    )

    const primary = contacts.find(
      (item) => item.isPrimary && item.isActive
    )

    const primaryContact: ClientContactSummary | null =
      primary
        ? {
            id: primary.id,
            clientId: primary.clientId,
            firstName: primary.firstName,
            lastName: primary.lastName,
            jobTitle: primary.jobTitle,
            roles: primary.roles,
            email: primary.email,
            phone: primary.phone,
            mobile: primary.mobile,
            preferredChannel: primary.preferredChannel,
            isPrimary: primary.isPrimary,
            isActive: primary.isActive,
          }
        : null

    const brandItems: BrandDirectoryItem[] =
      brands.map((brand) => ({
        id: brand.id,
        workspaceId: brand.workspaceId,
        clientId: brand.clientId,
        code: brand.code,
        name: brand.name,
        tagline: brand.tagline,
        industry: brand.industry,
        status: brand.status,
        website: brand.website,
        isPrimary: brand.isPrimary,
        updatedAt: brand.updatedAt,

        logoUrl:
          brand.visualIdentity?.logos.primaryUrl ??
          null,

        socialAccountCount:
          socialAccounts.filter(
            (account) => account.brandId === brand.id
          ).length,
      }))

    const socialItems: SocialAccountSummary[] =
      socialAccounts.map((account) => ({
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
        updatedAt: account.updatedAt,

        connectionStatus: account.connection.status,
        provider: account.connection.provider,

        followerCount:
          account.stats?.followerCount ?? null,

        subscriberCount:
          account.stats?.subscriberCount ?? null,
      }))

    const serviceItems: ClientServiceSummary[] =
      services.map((service) => ({
        id: service.id,
        clientId: service.clientId,
        brandId: service.brandId,
        serviceId: service.serviceId,
        subscriptionId: service.subscriptionId,
        name: service.name,
        category: service.category,
        status: service.status,
        price: service.price,
        billingCycle: service.billingCycle,
        startDate: service.startDate,
        endDate: service.endDate,
      }))

    return structuredClone({
      client,

      counts: {
        contacts: contacts.length,
        brands: brands.length,
        socialAccounts: socialAccounts.length,
        activeServices: services.length,
        activeSubscriptions: this.serviceManagement
          .listSubscriptions(id)
          .filter(item => item.status === 'active').length,
      },

      primaryContact,

      primaryBrand:
        brandItems.find((brand) => brand.isPrimary) ??
        null,

      recentBrands: brandItems
        .sort(
          (a, b) =>
            b.updatedAt.localeCompare(a.updatedAt)
        )
        .slice(0, 5),

      recentSocialAccounts: socialItems
        .sort(
          (a, b) =>
            b.updatedAt.localeCompare(a.updatedAt)
        )
        .slice(0, 5),

      activeServices: serviceItems,
    })
  }
}
