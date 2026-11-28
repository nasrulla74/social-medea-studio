import type {
  EntityId,
  WorkspaceId,
  ClientListQuery,
} from '@social-medea/shared-types'

import {
  clientListQuerySchema,
} from '../schemas/client-query.schema'

function normalizeQuery(
  input: ClientListQuery = {}
) {
  const query = clientListQuerySchema.parse(input)

  return {
    ...query,

    search: query.search || undefined,

    statuses: query.statuses?.length
      ? [...new Set(query.statuses)].sort()
      : undefined,

    types: query.types?.length
      ? [...new Set(query.types)].sort()
      : undefined,

    industries: query.industries?.length
      ? [...new Set(query.industries)].sort()
      : undefined,

    tags: query.tags?.length
      ? [...new Set(query.tags)].sort()
      : undefined,
  }
}

export const clientQueryKeys = {
  all: ['clients'] as const,

  workspace: (workspaceId: WorkspaceId) =>
    [
      ...clientQueryKeys.all,
      workspaceId,
    ] as const,

  lists: (workspaceId: WorkspaceId) =>
    [
      ...clientQueryKeys.workspace(workspaceId),
      'list',
    ] as const,

  list: (
    workspaceId: WorkspaceId,
    query: ClientListQuery = {}
  ) =>
    [
      ...clientQueryKeys.lists(workspaceId),
      normalizeQuery(query),
    ] as const,

  details: (workspaceId: WorkspaceId) =>
    [
      ...clientQueryKeys.workspace(workspaceId),
      'detail',
    ] as const,

  detail: (
    workspaceId: WorkspaceId,
    clientId: EntityId
  ) =>
    [
      ...clientQueryKeys.details(workspaceId),
      clientId,
    ] as const,

  overview: (
    workspaceId: WorkspaceId,
    clientId: EntityId
  ) =>
    [
      ...clientQueryKeys.detail(
        workspaceId,
        clientId
      ),
      'overview',
    ] as const,

  statistics: (workspaceId: WorkspaceId) =>
    [
      ...clientQueryKeys.workspace(workspaceId),
      'statistics',
    ] as const,
}
