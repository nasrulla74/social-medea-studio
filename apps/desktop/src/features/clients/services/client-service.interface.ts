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
}
