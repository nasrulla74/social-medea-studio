import {
  getActiveWorkspaceId,
  getWorkspaceRevision,
  isCurrentWorkspace,
} from '@/features/auth/context/active-workspace'

import {
  HttpClientError,
} from '@social-medea/api-client'

import {
  API_ERROR_CODES,
  type ApiErrorCode,
  type ApiFieldError,
  type Client,
  type ClientDirectoryItem,
  type ClientStatistics,
  type ClientOverview,
  type ClientContact,
  type ClientListQuery,
  type PaginatedResponse,
  type Brand,
  type SocialAccount,
  type Service,
  type ServicePackage,
  type ClientService as ClientServiceRecord,
  type ClientSubscription,
} from '@social-medea/shared-types'

import type { ClientService } from './client-service.interface'
import { ClientServiceError } from './client-service.error'

type Method = 'GET' | 'POST' | 'PATCH'

function segment(value: string): string {
  if (!value || value === '.' || value === '..') {
    throw new ClientServiceError(
      'VALIDATION_ERROR',
      'Invalid resource identifier.'
    )
  }

  return encodeURIComponent(value)
}

function clientPath(id: string): string {
  return `/clients/${segment(id)}`
}

function queryString(query: object): string {
  const params = new URLSearchParams()

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') {
      continue
    }

    if (Array.isArray(value)) {
      if (value.length) {
        params.set(key, value.join(','))
      }
    } else {
      params.set(key, String(value))
    }
  }

  const result = params.toString()

  return result ? `?${result}` : ''
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object'
    ? value as Record<string, unknown>
    : {}
}

function normalizeError(error: unknown): ClientServiceError {
  if (error instanceof ClientServiceError) {
    return error
  }

  if (error instanceof HttpClientError) {
    const body = object(error.body)
    const details = object(body.error ?? body)

    const statusCodes: Record<number, ApiErrorCode> = {
      400: 'VALIDATION_ERROR',
      401: 'UNAUTHENTICATED',
      403: 'FORBIDDEN',
      404: 'NOT_FOUND',
      409: 'CONFLICT',
      422: 'VALIDATION_ERROR',
      429: 'RATE_LIMIT_EXCEEDED',
      502: 'SERVICE_UNAVAILABLE',
      503: 'SERVICE_UNAVAILABLE',
      504: 'SERVICE_UNAVAILABLE',
    }

    const code =
      typeof details.code === 'string' &&
      Object.values(API_ERROR_CODES).includes(
        details.code as ApiErrorCode
      )
        ? details.code as ApiErrorCode
        : statusCodes[error.status] ?? 'INTERNAL_ERROR'

    const message =
      typeof details.message === 'string'
        ? details.message
        : Array.isArray(details.message)
          ? details.message.filter(
              item => typeof item === 'string'
            ).join(', ')
          : error.message

    const fieldErrors: ApiFieldError[] =
      Array.isArray(details.fieldErrors)
        ? details.fieldErrors.filter(
            (item): item is ApiFieldError =>
              item &&
              typeof item.field === 'string' &&
              typeof item.code === 'string' &&
              typeof item.message === 'string'
          )
        : []

    return new ClientServiceError(
      code,
      error.status >= 500
        ? 'The server could not complete the request.'
        : message,
      fieldErrors
    )
  }

  if (error instanceof Error && error.name === 'AbortError') {
    return new ClientServiceError(
      'SERVICE_UNAVAILABLE',
      'The API request timed out.'
    )
  }

  return new ClientServiceError(
    'SERVICE_UNAVAILABLE',
    'Unable to connect to the Social Medea API.'
  )
}

export class ApiClientService implements ClientService {
  private async request<T>(
    method: Method,
    path: string,
    body?: unknown
  ): Promise<T> {
    try {
      if (!window.desktopBusiness) {
        throw new ClientServiceError(
          'SERVICE_UNAVAILABLE',
          'Desktop API bridge is unavailable.'
        )
      }

      const workspaceId = getActiveWorkspaceId()
      const revision = getWorkspaceRevision()

      const response = await window.desktopBusiness.request({
        method,
        path,
        workspaceId,
        ...(method !== 'GET' ? { body: body ?? {} } : {}),
      })

      if (!isCurrentWorkspace(workspaceId, revision)) {
        throw new ClientServiceError(
          'SERVICE_UNAVAILABLE',
          'The workspace session has changed.'
        )
      }

      if (response.status === 401) {
        window.dispatchEvent(new Event('auth:expired'))
      }

      if (response.status < 200 || response.status >= 300) {
        throw new HttpClientError(
          `API request failed (${response.status})`,
          response.status,
          response.body
        )
      }

      const result = object(response.body)

      if (
        result.success !== true ||
        !('data' in result)
      ) {
        throw new ClientServiceError(
          'INTERNAL_ERROR',
          'Invalid response received from the API.'
        )
      }

      return result.data as T
    } catch (error) {
      throw normalizeError(error)
    }
  }

  private listRecords<T>(
    path: string,
    includeArchived = false
  ): Promise<T[]> {
    return this.request<T[]>(
      'GET',
      path + queryString({ includeArchived })
    )
  }

  private saveRecord<T>(
    path: string,
    request: unknown,
    id?: string
  ): Promise<T> {
    return id
      ? this.request<T>(
          'PATCH',
          `${path}/${segment(id)}`,
          request
        )
      : this.request<T>('POST', path, request)
  }

  private archiveRecord<T>(
    path: string,
    id: string,
    archived: boolean
  ): Promise<T> {
    return this.request<T>(
      archived ? 'PATCH' : 'POST',
      `${path}/${segment(id)}/${archived ? 'archive' : 'restore'}`,
      {}
    )
  }

  // Clients

  list(query: ClientListQuery = {}) {
    return this.request<PaginatedResponse<ClientDirectoryItem>>(
      'GET',
      '/clients' + queryString(query)
    )
  }

  getById(id: string) {
    return this.request<Client>('GET', clientPath(id))
  }

  getStatistics() {
    return this.request<ClientStatistics>(
      'GET',
      '/clients/statistics'
    )
  }

  getOverview(id: string) {
    return this.request<ClientOverview>(
      'GET',
      `${clientPath(id)}/overview`
    )
  }

  create(request: Parameters<ClientService['create']>[0]) {
    return this.request<Client>('POST', '/clients', request)
  }

  update(
    id: string,
    request: Parameters<ClientService['update']>[1]
  ) {
    return this.request<Client>(
      'PATCH', clientPath(id), request
    )
  }

  updateStatus(
    id: string,
    request: Parameters<ClientService['updateStatus']>[1]
  ) {
    return this.request<Client>(
      'PATCH', `${clientPath(id)}/status`, request
    )
  }

  archive(
    id: string,
    request: Parameters<ClientService['archive']>[1] = {}
  ) {
    return this.request<Client>(
      'PATCH', `${clientPath(id)}/archive`, request
    )
  }

  restore(
    id: string,
    request: Parameters<ClientService['restore']>[1]
  ) {
    return this.request<Client>(
      'POST', `${clientPath(id)}/restore`, request
    )
  }

  // Contacts

  listContacts(clientId: string, includeArchived = false) {
    return this.listRecords<ClientContact>(
      `${clientPath(clientId)}/contacts`,
      includeArchived
    )
  }

  getContact(clientId: string, contactId: string) {
    return this.request<ClientContact>(
      'GET',
      `${clientPath(clientId)}/contacts/${segment(contactId)}`
    )
  }

  createContact(
    clientId: string,
    request: Parameters<ClientService['createContact']>[1]
  ) {
    return this.saveRecord<ClientContact>(
      `${clientPath(clientId)}/contacts`, request
    )
  }

  updateContact(
    clientId: string,
    contactId: string,
    request: Parameters<ClientService['updateContact']>[2]
  ) {
    return this.saveRecord<ClientContact>(
      `${clientPath(clientId)}/contacts`, request, contactId
    )
  }

  setPrimaryContact(clientId: string, contactId: string) {
    return this.request<ClientContact>(
      'PATCH',
      `${clientPath(clientId)}/contacts/${segment(contactId)}/primary`,
      {}
    )
  }

  setContactActive(
    clientId: string,
    contactId: string,
    isActive: boolean
  ) {
    return this.request<ClientContact>(
      'PATCH',
      `${clientPath(clientId)}/contacts/${segment(contactId)}/status`,
      { isActive }
    )
  }

  archiveContact(clientId: string, contactId: string) {
    return this.archiveRecord<ClientContact>(
      `${clientPath(clientId)}/contacts`, contactId, true
    )
  }

  restoreContact(clientId: string, contactId: string) {
    return this.archiveRecord<ClientContact>(
      `${clientPath(clientId)}/contacts`, contactId, false
    )
  }

  // Brands

  brandDirectory() {
    return this.request<Awaited<ReturnType<ClientService['brandDirectory']>>>('GET', '/brand-studio')
  }

  listBrands(clientId: string, includeArchived = false) {
    return this.listRecords<Brand>(
      `${clientPath(clientId)}/brands`, includeArchived
    )
  }

  saveBrand(
    clientId: string,
    request: Parameters<ClientService['saveBrand']>[1],
    id?: string
  ) {
    return this.saveRecord<Brand>(
      `${clientPath(clientId)}/brands`, request, id
    )
  }

  archiveBrand(clientId: string, id: string, archived: boolean) {
    return this.archiveRecord<Brand>(
      `${clientPath(clientId)}/brands`, id, archived
    )
  }

  // Social accounts

  listSocialAccounts(clientId: string, includeArchived = false) {
    return this.listRecords<SocialAccount>(
      `${clientPath(clientId)}/social-accounts`, includeArchived
    )
  }

  saveSocialAccount(
    clientId: string,
    request: Parameters<ClientService['saveSocialAccount']>[1],
    id?: string
  ) {
    return this.saveRecord<SocialAccount>(
      `${clientPath(clientId)}/social-accounts`, request, id
    )
  }

  archiveSocialAccount(
    clientId: string,
    id: string,
    archived: boolean
  ) {
    return this.archiveRecord<SocialAccount>(
      `${clientPath(clientId)}/social-accounts`, id, archived
    )
  }

  // Service catalogue

  listServiceCatalogue(includeArchived = false) {
    return this.listRecords<Service>(
      '/services', includeArchived
    )
  }

  saveCatalogueService(
    request: Parameters<ClientService['saveCatalogueService']>[0],
    id?: string
  ) {
    return this.saveRecord<Service>('/services', request, id)
  }

  archiveCatalogueService(id: string, archived: boolean) {
    return this.archiveRecord<Service>('/services', id, archived)
  }

  // Service packages

  listServicePackages(includeArchived = false) {
    return this.listRecords<ServicePackage>(
      '/service-packages', includeArchived
    )
  }

  saveServicePackage(
    request: Parameters<ClientService['saveServicePackage']>[0],
    id?: string
  ) {
    return this.saveRecord<ServicePackage>(
      '/service-packages', request, id
    )
  }

  archiveServicePackage(id: string, archived: boolean) {
    return this.archiveRecord<ServicePackage>(
      '/service-packages', id, archived
    )
  }

  // Assigned services

  listClientServices(clientId: string, includeArchived = false) {
    return this.listRecords<ClientServiceRecord>(
      `${clientPath(clientId)}/services`, includeArchived
    )
  }

  saveClientService(
    clientId: string,
    request: Parameters<ClientService['saveClientService']>[1],
    id?: string
  ) {
    return this.saveRecord<ClientServiceRecord>(
      `${clientPath(clientId)}/services`, request, id
    )
  }

  archiveClientService(
    clientId: string,
    id: string,
    archived: boolean
  ) {
    return this.archiveRecord<ClientServiceRecord>(
      `${clientPath(clientId)}/services`, id, archived
    )
  }

  // Subscriptions

  listClientSubscriptions(
    clientId: string,
    includeArchived = false
  ) {
    return this.listRecords<ClientSubscription>(
      `${clientPath(clientId)}/subscriptions`, includeArchived
    )
  }

  saveClientSubscription(
    clientId: string,
    request: Parameters<ClientService['saveClientSubscription']>[1],
    id?: string
  ) {
    return this.saveRecord<ClientSubscription>(
      `${clientPath(clientId)}/subscriptions`, request, id
    )
  }

  archiveClientSubscription(
    clientId: string,
    id: string,
    archived: boolean
  ) {
    return this.archiveRecord<ClientSubscription>(
      `${clientPath(clientId)}/subscriptions`, id, archived
    )
  }
}
