import type {
  Service,
  ServicePackage,
  ClientService,
  ClientSubscription,
  AuditableEntity,
  ArchivableEntity,
  EntityId,
} from '@social-medea/shared-types'

import { z } from 'zod'

import {
  MOCK_ADMIN_ID,
  MOCK_WORKSPACE_ID,
  MOCK_SERVICE_CATALOG,
} from '../mocks'

import {
  serviceSchema,
  servicePackageSchema,
  clientServiceSchema,
  subscriptionSchema,
} from '../schemas/service-management.schema'

import type {
  ServiceRequest,
  ServicePackageRequest,
  ClientServiceRequest,
  SubscriptionRequest,
} from '../schemas/service-management.schema'

import { ClientServiceError } from './client-service.error'

type ManagedEntity = AuditableEntity & ArchivableEntity

export class ServiceManagementRepository {
  private readonly catalogue = structuredClone(
    MOCK_SERVICE_CATALOG
  )

  private readonly packages: ServicePackage[] = []

  private readonly subscriptions: ClientSubscription[] = []

  private nextServiceNumber = Math.max(
    0,
    ...MOCK_SERVICE_CATALOG.map(
      item => Number(item.code.split('-')[1])
    )
  ) + 1

  private nextPackageNumber = 1

  constructor(
    private readonly assignments: ClientService[]
  ) {}

  private validate<T extends z.ZodType>(
    schema: T,
    input: unknown
  ): z.output<T> {
    const result = schema.safeParse(input)

    if (!result.success) {
      throw new ClientServiceError(
        'VALIDATION_ERROR',
        'Please correct the invalid fields.',
        result.error.issues.map(issue => ({
          field: issue.path.map(String).join('.'),
          code: issue.code,
          message: issue.message,
        }))
      )
    }

    return result.data
  }

  private entity(): ManagedEntity {
    const timestamp = new Date().toISOString()

    return {
      id: crypto.randomUUID(),
      workspaceId: MOCK_WORKSPACE_ID,
      createdAt: timestamp,
      updatedAt: timestamp,
      createdBy: MOCK_ADMIN_ID,
      updatedBy: MOCK_ADMIN_ID,
      archivedAt: null,
      archivedBy: null,
    }
  }

  private touch(record: ManagedEntity) {
    record.updatedAt = new Date().toISOString()
    record.updatedBy = MOCK_ADMIN_ID
  }

  private find<T extends ManagedEntity>(
    records: T[],
    id: EntityId
  ): T {
    const record = records.find(item =>
      item.id === id &&
      item.workspaceId === MOCK_WORKSPACE_ID
    )

    if (!record) {
      throw new ClientServiceError(
        'NOT_FOUND',
        'Record could not be found.'
      )
    }

    return record
  }

  private ensureEditable(record: ManagedEntity) {
    if (record.archivedAt !== null) {
      throw new ClientServiceError(
        'RESOURCE_ARCHIVED',
        'Restore this record before making changes.'
      )
    }
  }

  private list<T extends ManagedEntity & { name: string }>(
    records: T[],
    includeArchived: boolean
  ): T[] {
    return structuredClone(
      records
        .filter(item =>
          item.workspaceId === MOCK_WORKSPACE_ID &&
          (includeArchived || item.archivedAt === null)
        )
        .sort((a, b) => a.name.localeCompare(b.name))
    )
  }

  private setArchived<T extends ManagedEntity>(
    record: T,
    archived: boolean
  ): T {
    record.archivedAt = archived
      ? record.archivedAt ?? new Date().toISOString()
      : null

    record.archivedBy = archived ? MOCK_ADMIN_ID : null

    this.touch(record)

    return structuredClone(record)
  }

  private ensureAvailableService(id: EntityId): Service {
    const service = this.find(this.catalogue, id)

    if (!service.isActive || service.archivedAt !== null) {
      throw new ClientServiceError(
        'INVALID_STATUS_TRANSITION',
        'Select an active service.'
      )
    }

    return service
  }

  listServices(includeArchived = false): Service[] {
    return this.list(this.catalogue, includeArchived)
  }

  saveService(request: ServiceRequest, id?: EntityId): Service {
    const data = this.validate(serviceSchema, request)

    if (id) {
      const record = this.find(this.catalogue, id)

      this.ensureEditable(record)
      Object.assign(record, data)
      this.touch(record)

      return structuredClone(record)
    }

    const record: Service = {
      ...this.entity(),
      ...data,
      code: `SV-${String(this.nextServiceNumber++).padStart(5, '0')}`,
    }

    this.catalogue.push(record)

    return structuredClone(record)
  }

  archiveService(id: EntityId, archived: boolean): Service {
    const record = this.find(this.catalogue, id)

    if (archived) record.isActive = false

    return this.setArchived(record, archived)
  }

  listPackages(includeArchived = false): ServicePackage[] {
    return this.list(this.packages, includeArchived)
  }

  savePackage(
    request: ServicePackageRequest,
    id?: EntityId
  ): ServicePackage {
    const data = this.validate(servicePackageSchema, request)

    for (const item of data.items) {
      this.ensureAvailableService(item.serviceId)
    }

    if (id) {
      const record = this.find(this.packages, id)

      this.ensureEditable(record)
      Object.assign(record, data)
      this.touch(record)

      return structuredClone(record)
    }

    const record: ServicePackage = {
      ...this.entity(),
      ...data,
      code: `PK-${String(this.nextPackageNumber++).padStart(5, '0')}`,
    }

    this.packages.push(record)

    return structuredClone(record)
  }

  archivePackage(id: EntityId, archived: boolean): ServicePackage {
    const record = this.find(this.packages, id)

    if (archived) record.isActive = false

    return this.setArchived(record, archived)
  }

  listAssignments(
    clientId: EntityId,
    includeArchived = false
  ): ClientService[] {
    return this.list(
      this.assignments.filter(item => item.clientId === clientId),
      includeArchived
    )
  }

  saveAssignment(
    clientId: EntityId,
    request: ClientServiceRequest,
    id?: EntityId
  ): ClientService {
    const data = this.validate(clientServiceSchema, request)

    if (id) {
      const record = this.find(
        this.assignments.filter(item => item.clientId === clientId),
        id
      )

      this.ensureEditable(record)

      if (record.serviceId !== data.serviceId || record.subscriptionId) {
        throw new ClientServiceError(
          'VALIDATION_ERROR',
          'The linked service cannot be changed.'
        )
      }

      Object.assign(record, data)
      this.touch(record)

      return structuredClone(record)
    }

    const service = this.ensureAvailableService(data.serviceId)

    const record: ClientService = {
      ...this.entity(),
      ...data,
      clientId,
      category: service.category,
      subscriptionId: null,
    }

    this.assignments.push(record)

    return structuredClone(record)
  }

  archiveAssignment(
    clientId: EntityId,
    id: EntityId,
    archived: boolean
  ): ClientService {
    const record = this.find(
      this.assignments.filter(item => item.clientId === clientId),
      id
    )

    if (record.subscriptionId) {
      throw new ClientServiceError(
        'VALIDATION_ERROR',
        'Manage this service through its subscription.'
      )
    }

    record.status = archived ? 'cancelled' : 'draft'
    record.autoRenew = false

    return this.setArchived(record, archived)
  }

  listSubscriptions(
    clientId: EntityId,
    includeArchived = false
  ): ClientSubscription[] {
    return this.list(
      this.subscriptions.filter(item => item.clientId === clientId),
      includeArchived
    )
  }

  saveSubscription(
    clientId: EntityId,
    request: SubscriptionRequest,
    id?: EntityId
  ): ClientSubscription {
    const data = this.validate(subscriptionSchema, request)

    const cancelledAt = data.status === 'cancelled'
      ? new Date().toISOString().slice(0, 10)
      : null

    if (id) {
      const record = this.find(
        this.subscriptions.filter(item => item.clientId === clientId),
        id
      )

      this.ensureEditable(record)

      if (record.packageId !== data.packageId) {
        throw new ClientServiceError(
          'VALIDATION_ERROR',
          'The linked package cannot be changed.'
        )
      }

      Object.assign(record, data, {
        cancelledAt: cancelledAt
          ? record.cancelledAt ?? cancelledAt
          : null,
      })

      this.touch(record)

      return structuredClone(record)
    }

    const servicePackage = this.find(
      this.packages,
      data.packageId
    )

    if (
      !servicePackage.isActive ||
      servicePackage.archivedAt !== null ||
      servicePackage.billingCycle === 'one_time'
    ) {
      throw new ClientServiceError(
        'VALIDATION_ERROR',
        'Select an active recurring service package.'
      )
    }

    for (const item of servicePackage.items) {
      this.ensureAvailableService(item.serviceId)
    }

    const record: ClientSubscription = {
      ...this.entity(),
      ...data,
      clientId,
      cancelledAt,
    }

    this.subscriptions.push(record)

    return structuredClone(record)
  }

  archiveSubscription(
    clientId: EntityId,
    id: EntityId,
    archived: boolean
  ): ClientSubscription {
    const record = this.find(
      this.subscriptions.filter(item => item.clientId === clientId),
      id
    )

    record.status = archived ? 'cancelled' : 'draft'
    record.autoRenew = false
    record.cancelledAt = archived
      ? record.cancelledAt ?? new Date().toISOString().slice(0, 10)
      : null

    return this.setArchived(record, archived)
  }
}
