import type {
  ClientContact as DatabaseContact,
} from '@social-medea/database'

import type {
  ClientContact,
  ClientContactSummary,
} from '@social-medea/shared-types'

export function mapContact(
  record: DatabaseContact
): ClientContact {
  return {
    ...record,

    roles: record.roles as ClientContact['roles'],

    preferredChannel:
      record.preferredChannel as ClientContact['preferredChannel'],

    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    archivedAt: record.archivedAt?.toISOString() ?? null,
  }
}

export function mapContactSummary(
  record: DatabaseContact
): ClientContactSummary {
  const contact = mapContact(record)

  return {
    id: contact.id,
    clientId: contact.clientId,
    firstName: contact.firstName,
    lastName: contact.lastName,
    jobTitle: contact.jobTitle,
    roles: contact.roles,
    email: contact.email,
    phone: contact.phone,
    mobile: contact.mobile,
    preferredChannel: contact.preferredChannel,
    isPrimary: contact.isPrimary,
    isActive: contact.isActive,
  }
}
