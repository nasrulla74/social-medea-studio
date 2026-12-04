import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  Inject,

} from '@nestjs/common'

import { ContactsService } from './contacts.service'
import { mapContact } from './contacts.mapper'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { success } from '../common/api-response'

@Controller('clients/:clientId/contacts')
@WorkspaceAccess()
export class ContactsController {
  constructor(
    @Inject(ContactsService)
    private readonly contacts: ContactsService
  ) {}

  @Get()
  async list(
    @Param('clientId') clientId: string,
    @Query() query: unknown
  ) {
    const records = await this.contacts.list(
      clientId, query
    )

    return success(records.map(mapContact))
  }

  @Get(':contactId')
  async get(
    @Param('clientId') clientId: string,
    @Param('contactId') contactId: string
  ) {
    return success(mapContact(
      await this.contacts.get(clientId, contactId)
    ))
  }

  @Post()
  async create(
    @Param('clientId') clientId: string,
    @Body() body: unknown
  ) {
    return success(mapContact(
      await this.contacts.create(clientId, body)
    ))
  }

  @Patch(':contactId')
  async update(
    @Param('clientId') clientId: string,
    @Param('contactId') contactId: string,
    @Body() body: unknown
  ) {
    return success(mapContact(
      await this.contacts.update(
        clientId, contactId, body
      )
    ))
  }

  @Patch(':contactId/primary')
  async setPrimary(
    @Param('clientId') clientId: string,
    @Param('contactId') contactId: string
  ) {
    return success(mapContact(
      await this.contacts.setPrimary(
        clientId, contactId
      )
    ))
  }

  @Patch(':contactId/status')
  async setActive(
    @Param('clientId') clientId: string,
    @Param('contactId') contactId: string,
    @Body() body: unknown
  ) {
    return success(mapContact(
      await this.contacts.setActive(
        clientId, contactId, body
      )
    ))
  }

  @Patch(':contactId/archive')
  async archive(
    @Param('clientId') clientId: string,
    @Param('contactId') contactId: string
  ) {
    return success(mapContact(
      await this.contacts.archive(
        clientId, contactId
      )
    ))
  }

  @Post(':contactId/restore')
  async restore(
    @Param('clientId') clientId: string,
    @Param('contactId') contactId: string
  ) {
    return success(mapContact(
      await this.contacts.restore(
        clientId, contactId
      )
    ))
  }
}
