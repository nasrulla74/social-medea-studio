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
}
