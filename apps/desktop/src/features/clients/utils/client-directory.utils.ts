import {
  clientListQuerySchema,
} from '../schemas'

import type {
  Client,
  ClientContact,
  Brand,
  ClientService,
  SocialAccount,
  ClientDirectoryItem,
  ClientListQuery,
  PaginatedResponse,
} from '@social-medea/shared-types'

export interface ClientRelations {
  contacts: ClientContact[]
  brands: Brand[]
  services: ClientService[]
  socialAccounts: SocialAccount[]
}

export function toClientDirectoryItem(
  client: Client,
  relations: ClientRelations
): ClientDirectoryItem {
  return {
    id: client.id,
    workspaceId: client.workspaceId,
    code: client.code,
    name: client.name,
    logoUrl: client.logoUrl,
    type: client.type,
    industry: client.industry,
    status: client.status,
    email: client.email,
    phone: client.phone,
    accountManagerId: client.accountManagerId,
    tags: [...client.tags],
    createdAt: client.createdAt,
    updatedAt: client.updatedAt,

    contactCount: relations.contacts.filter(
      (item) =>
        item.clientId === client.id &&
        item.archivedAt === null
    ).length,

    brandCount: relations.brands.filter(
      (item) =>
        item.clientId === client.id &&
        item.archivedAt === null
    ).length,

    socialAccountCount: relations.socialAccounts.filter(
      (item) =>
        item.clientId === client.id &&
        item.archivedAt === null
    ).length,

    activeServiceCount: relations.services.filter(
      (item) =>
        item.clientId === client.id &&
        item.archivedAt === null &&
        item.status === 'active'
    ).length,
  }
}

export function queryClientDirectory(
  clients: Client[],
  relations: ClientRelations,
  input: ClientListQuery = {}
): PaginatedResponse<ClientDirectoryItem> {
  const query = clientListQuerySchema.parse(input)

  const search = query.search?.toLowerCase() ?? ''

  const filtered = clients.filter((client) => {
    if (
      !query.includeArchived &&
      client.status === 'archived'
    ) {
      return false
    }

    if (
      query.statuses?.length &&
      !query.statuses.includes(client.status)
    ) {
      return false
    }

    if (
      query.types?.length &&
      !query.types.includes(client.type)
    ) {
      return false
    }

    if (
      query.industries?.length &&
      (
        client.industry === null ||
        !query.industries.includes(client.industry)
      )
    ) {
      return false
    }

    if (
      query.accountManagerId &&
      client.accountManagerId !== query.accountManagerId
    ) {
      return false
    }

    if (
      query.countryCode &&
      client.address?.countryCode !== query.countryCode
    ) {
      return false
    }

    if (
      query.tags?.length &&
      !query.tags.every(
        (tag) => client.tags.includes(tag)
      )
    ) {
      return false
    }

    if (search) {
      const searchable = [
        client.name,
        client.code,
        client.legalName,
        client.email,
        client.phone,
        client.website,
        client.industry,
        client.address?.city,
        ...client.tags,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      if (!searchable.includes(search)) {
        return false
      }
    }

    return true
  })

  const direction =
    query.sortDirection === 'desc' ? -1 : 1

  filtered.sort((a, b) => {
    const comparison = String(a[query.sortBy])
      .localeCompare(
        String(b[query.sortBy]),
        'en',
        {
          numeric: true,
          sensitivity: 'base',
        }
      )

    return comparison * direction ||
      a.id.localeCompare(b.id)
  })

  const totalItems = filtered.length

  const totalPages = Math.ceil(
    totalItems / query.pageSize
  )

  const offset =
    (query.page - 1) * query.pageSize

  const items = filtered
    .slice(offset, offset + query.pageSize)
    .map(
      (client) =>
        toClientDirectoryItem(client, relations)
    )

  return {
    items,

    meta: {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1,
    },
  }
}
