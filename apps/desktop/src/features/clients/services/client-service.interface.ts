import type { SocialAccount as ManagedSocialAccount } from '@social-medea/shared-types'
import type { SocialAccountRequest } from '../schemas/social-account.schema'

import type { Brand } from '@social-medea/shared-types'
import type { BrandRequest } from '../schemas/brand.schema'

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

import type {
  ClientContact,
} from '@social-medea/shared-types'

import type {
  CreateContactRequest,
  UpdateContactRequest,
} from '../schemas/contact.schema'

import type {
  EntityId,
  Client,
  ClientDirectoryItem,
  ClientListQuery,
  ClientStatistics,
  ClientOverview,
  PaginatedResponse,
  CreateClientRequest,
  UpdateClientRequest,
  UpdateClientStatusRequest,
  ArchiveClientRequest,
  RestoreClientRequest,
} from '@social-medea/shared-types'

export interface ClientService {
  list(
    query?: ClientListQuery
  ): Promise<PaginatedResponse<ClientDirectoryItem>>

  getById(id: EntityId): Promise<Client>

  getStatistics(): Promise<ClientStatistics>

  getOverview(id: EntityId): Promise<ClientOverview>

  create(request: CreateClientRequest): Promise<Client>

  update(
    id: EntityId,
    request: UpdateClientRequest
  ): Promise<Client>

  updateStatus(
    id: EntityId,
    request: UpdateClientStatusRequest
  ): Promise<Client>

  archive(
    id: EntityId,
    request?: ArchiveClientRequest
  ): Promise<Client>

  restore(
    id: EntityId,
    request: RestoreClientRequest
  ): Promise<Client>

  listContacts(
    clientId: EntityId,
    includeArchived?: boolean
  ): Promise<ClientContact[]>

  getContact(
    clientId: EntityId,
    contactId: EntityId
  ): Promise<ClientContact>

  createContact(
    clientId: EntityId,
    request: CreateContactRequest
  ): Promise<ClientContact>

  updateContact(
    clientId: EntityId,
    contactId: EntityId,
    request: UpdateContactRequest
  ): Promise<ClientContact>

  setPrimaryContact(
    clientId: EntityId,
    contactId: EntityId
  ): Promise<ClientContact>

  setContactActive(
    clientId: EntityId,
    contactId: EntityId,
    isActive: boolean
  ): Promise<ClientContact>

  archiveContact(
    clientId: EntityId,
    contactId: EntityId
  ): Promise<ClientContact>

  restoreContact(
    clientId: EntityId,
    contactId: EntityId
  ): Promise<ClientContact>

  listServiceCatalogue(includeArchived?: boolean): Promise<Service[]>

  saveCatalogueService(request: ServiceRequest, id?: EntityId): Promise<Service>

  archiveCatalogueService(id: EntityId, archived: boolean): Promise<Service>

  listServicePackages(includeArchived?: boolean): Promise<ServicePackage[]>

  saveServicePackage(request: ServicePackageRequest, id?: EntityId): Promise<ServicePackage>

  archiveServicePackage(id: EntityId, archived: boolean): Promise<ServicePackage>

  listClientServices(clientId: EntityId, includeArchived?: boolean): Promise<ClientServiceRecord[]>

  saveClientService(clientId: EntityId, request: ClientServiceRequest, id?: EntityId): Promise<ClientServiceRecord>

  archiveClientService(clientId: EntityId, id: EntityId, archived: boolean): Promise<ClientServiceRecord>

  listClientSubscriptions(clientId: EntityId, includeArchived?: boolean): Promise<ClientSubscription[]>

  saveClientSubscription(clientId: EntityId, request: SubscriptionRequest, id?: EntityId): Promise<ClientSubscription>

  archiveClientSubscription(clientId: EntityId, id: EntityId, archived: boolean): Promise<ClientSubscription>

  brandDirectory(): Promise<{ id: string; code: string; name: string; brands: Brand[] }[]>

  listBrands(
    clientId: EntityId,
    includeArchived?: boolean
  ): Promise<Brand[]>

  saveBrand(
    clientId: EntityId,
    request: BrandRequest,
    id?: EntityId
  ): Promise<Brand>

  archiveBrand(
    clientId: EntityId,
    id: EntityId,
    archived: boolean
  ): Promise<Brand>

  listSocialAccounts(
    clientId: EntityId,
    includeArchived?: boolean
  ): Promise<ManagedSocialAccount[]>

  saveSocialAccount(
    clientId: EntityId,
    request: SocialAccountRequest,
    id?: EntityId
  ): Promise<ManagedSocialAccount>

  archiveSocialAccount(
    clientId: EntityId,
    id: EntityId,
    archived: boolean
  ): Promise<ManagedSocialAccount>
}
