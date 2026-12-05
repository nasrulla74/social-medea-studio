import { WorkspacePermission } from '../common/context/workspace-permissions'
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

import { SocialAccountsService } from './social-accounts.service'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { success } from '../common/api-response'

@Controller('clients/:clientId/social-accounts')
@WorkspaceAccess()
export class SocialAccountsController {
  constructor(
    @Inject(SocialAccountsService)
    private readonly accounts: SocialAccountsService
  ) {}

  @Get()
  @WorkspacePermission('read')
  async list(
    @Param('clientId') clientId: string,
    @Query() query: unknown
  ) {
    return success(
      await this.accounts.list(clientId, query)
    )
  }

  @Get(':id')
  @WorkspacePermission('read')
  async get(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.accounts.get(clientId, id)
    )
  }

  @Post()
  @WorkspacePermission('write')
  async create(
    @Param('clientId') clientId: string,
    @Body() body: unknown
  ) {
    return success(
      await this.accounts.save(clientId, body)
    )
  }

  @Patch(':id')
  @WorkspacePermission('write')
  async update(
    @Param('clientId') clientId: string,
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      await this.accounts.save(clientId, body, id)
    )
  }

  @Patch(':id/archive')
  @WorkspacePermission('admin')
  async archive(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.accounts.archive(clientId, id, true)
    )
  }

  @Post(':id/restore')
  @WorkspacePermission('admin')
  async restore(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.accounts.archive(clientId, id, false)
    )
  }
}
