import {
  Injectable,
  Inject,
  NotFoundException,
  ConflictException,
} from '@nestjs/common'

import type { Prisma } from '@social-medea/database'
import { z } from 'zod'

import { DatabaseService } from '../database/database.service'
import { ClientsRepository } from '../clients/clients.repository'

import { getWorkspaceId, getUserId } from '../common/context/workspace-context'

import { validate } from '../common/validation/validate'
import { contactSchema } from '../common/validation/contact.schema'

const listSchema = z.strictObject({
  includeArchived: z.enum(['true', 'false'])
    .default('false')
    .transform(value => value === 'true'),
})

const statusSchema = z.strictObject({
  isActive: z.boolean(),
})

@Injectable()
export class ContactsService {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,

    @Inject(ClientsRepository)
    private readonly clients: ClientsRepository
  ) {}

  private async lockClient(
    tx: Prisma.TransactionClient,
    clientId: string
  ) {
    await tx.$queryRaw`
      SELECT id
      FROM clients
      WHERE id = ${clientId}
        AND "workspaceId" = ${getWorkspaceId()}
      FOR UPDATE
    `

    const client = await this.clients.find(clientId, tx)

    if (client.archivedAt) {
      throw new ConflictException({
        code: 'RESOURCE_ARCHIVED',
        message: 'Restore this client before making changes.',
      })
    }
  }

  private async find(
    clientId: string,
    contactId: string,
    db: Prisma.TransactionClient = this.database
  ) {
    const contact = await db.clientContact.findFirst({
      where: {
        workspaceId: getWorkspaceId(),
        clientId,
        id: contactId,
      },
    })

    if (!contact) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Contact could not be found.',
      })
    }

    return contact
  }

  private ensureEditable(contact: {
    archivedAt: Date | null
  }) {
    if (contact.archivedAt) {
      throw new ConflictException({
        code: 'RESOURCE_ARCHIVED',
        message: 'Restore this contact before editing.',
      })
    }
  }

  private async clearPrimary(
    tx: Prisma.TransactionClient,
    clientId: string,
    exceptId?: string
  ) {
    await tx.clientContact.updateMany({
      where: {
        workspaceId: getWorkspaceId(),
        clientId,
        isPrimary: true,
        ...(exceptId ? {
          id: { not: exceptId },
        } : {}),
      },

      data: {
        isPrimary: false,
        updatedBy: getUserId(),
      },
    })
  }

  async list(clientId: string, input: unknown) {
    const query = validate(listSchema, input)

    await this.clients.find(clientId)

    return this.database.clientContact.findMany({
      where: {
        workspaceId: getWorkspaceId(),
        clientId,
        ...(!query.includeArchived
          ? { archivedAt: null }
          : {}),
      },

      orderBy: [
        { isPrimary: 'desc' },
        { firstName: 'asc' },
        { lastName: 'asc' },
        { id: 'asc' },
      ],
    })
  }

  async get(clientId: string, contactId: string) {
    await this.clients.find(clientId)

    return this.find(clientId, contactId)
  }

  async create(clientId: string, input: unknown) {
    const request = validate(contactSchema, input)

    return this.database.$transaction(async tx => {
      await this.lockClient(tx, clientId)

      if (request.isPrimary) {
        await this.clearPrimary(tx, clientId)
      }

      return tx.clientContact.create({
        data: {
          ...request,
          workspaceId: getWorkspaceId(),
          clientId,
          createdBy: getUserId(),
          updatedBy: getUserId(),
        },
      })
    })
  }

  async update(
    clientId: string,
    contactId: string,
    input: unknown
  ) {
    const request = validate(contactSchema, input)

    return this.database.$transaction(async tx => {
      await this.lockClient(tx, clientId)

      const contact = await this.find(
        clientId, contactId, tx
      )

      this.ensureEditable(contact)

      if (request.isPrimary) {
        await this.clearPrimary(
          tx, clientId, contactId
        )
      }

      return tx.clientContact.update({
        where: {
          workspaceId_id: {
            workspaceId: getWorkspaceId(),
            id: contactId,
          },
          clientId,
        },

        data: {
          ...request,
          updatedBy: getUserId(),
        },
      })
    })
  }

  async setPrimary(
    clientId: string,
    contactId: string
  ) {
    return this.database.$transaction(async tx => {
      await this.lockClient(tx, clientId)

      const contact = await this.find(
        clientId, contactId, tx
      )

      this.ensureEditable(contact)

      if (!contact.isActive) {
        throw new ConflictException({
          code: 'INVALID_STATUS_TRANSITION',
          message: 'Activate this contact first.',
        })
      }

      await this.clearPrimary(
        tx, clientId, contactId
      )

      return tx.clientContact.update({
        where: {
          workspaceId_id: {
            workspaceId: getWorkspaceId(),
            id: contactId,
          },
          clientId,
        },

        data: {
          isPrimary: true,
          updatedBy: getUserId(),
        },
      })
    })
  }

  async setActive(
    clientId: string,
    contactId: string,
    input: unknown
  ) {
    const request = validate(statusSchema, input)

    return this.database.$transaction(async tx => {
      await this.lockClient(tx, clientId)

      const contact = await this.find(
        clientId, contactId, tx
      )

      this.ensureEditable(contact)

      return tx.clientContact.update({
        where: {
          workspaceId_id: {
            workspaceId: getWorkspaceId(),
            id: contactId,
          },
          clientId,
        },

        data: {
          isActive: request.isActive,

          ...(!request.isActive
            ? { isPrimary: false }
            : {}),

          updatedBy: getUserId(),
        },
      })
    })
  }

  async archive(
    clientId: string,
    contactId: string
  ) {
    return this.database.$transaction(async tx => {
      await this.lockClient(tx, clientId)

      const contact = await this.find(
        clientId, contactId, tx
      )

      if (contact.archivedAt) return contact

      return tx.clientContact.update({
        where: {
          workspaceId_id: {
            workspaceId: getWorkspaceId(),
            id: contactId,
          },
          clientId,
        },

        data: {
          isActive: false,
          isPrimary: false,
          archivedAt: new Date(),
          archivedBy: getUserId(),
          updatedBy: getUserId(),
        },
      })
    })
  }

  async restore(
    clientId: string,
    contactId: string
  ) {
    return this.database.$transaction(async tx => {
      await this.lockClient(tx, clientId)

      const contact = await this.find(
        clientId, contactId, tx
      )

      if (!contact.archivedAt) {
        throw new ConflictException({
          code: 'INVALID_STATUS_TRANSITION',
          message: 'Only archived contacts can be restored.',
        })
      }

      return tx.clientContact.update({
        where: {
          workspaceId_id: {
            workspaceId: getWorkspaceId(),
            id: contactId,
          },
          clientId,
        },

        data: {
          isActive: false,
          isPrimary: false,
          archivedAt: null,
          archivedBy: null,
          updatedBy: getUserId(),
        },
      })
    })
  }
}
