import { WorkspacePermission } from '../common/context/workspace-permissions'
import { ClientsOverviewService } from './clients-overview.service'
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

import { ClientsRepository } from './clients.repository'
import { ClientsDirectoryService } from './clients-directory.service'
import { ClientsLifecycleService } from './clients-lifecycle.service'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { success } from '../common/api-response'
import { mapClient } from './clients.mapper'

@Controller('clients')
@WorkspaceAccess()
export class ClientsController {
  constructor(
    @Inject(ClientsRepository)
    private readonly clients: ClientsRepository,

    @Inject(ClientsDirectoryService)
    private readonly directory: ClientsDirectoryService,

    @Inject(ClientsLifecycleService)
    private readonly lifecycle: ClientsLifecycleService,

    @Inject(ClientsOverviewService)
    private readonly overview: ClientsOverviewService
  ) {}

  @Get()
  @WorkspacePermission('read')
  async list(@Query() query: Record<string, unknown>) {
    return success(await this.directory.list(query))
  }

  @Get('statistics')
  @WorkspacePermission('read')
  async statistics() {
    return success(await this.directory.statistics())
  }

  @Get(':id/overview')
  @WorkspacePermission('read')
  async getOverview(@Param('id') id: string) {
    return success(await this.overview.get(id))
  }

  @Get(':id')
  @WorkspacePermission('read')
  async getClient(@Param('id') id: string) {
    return success(
      mapClient(await this.clients.find(id))
    )
  }

  @Post()
  @WorkspacePermission('write')
  async createClient(@Body() body: unknown) {
    return success(
      mapClient(await this.clients.create(body))
    )
  }

  @Patch(':id')
  @WorkspacePermission('write')
  async updateClient(
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      mapClient(await this.clients.update(id, body))
    )
  }

  @Patch(':id/status')
  @WorkspacePermission('write')
  async updateStatus(
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      mapClient(await this.lifecycle.updateStatus(id, body))
    )
  }

  @Patch(':id/archive')
  @WorkspacePermission('admin')
  async archive(
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      mapClient(await this.lifecycle.archive(id, body))
    )
  }

  @Post(':id/restore')
  @WorkspacePermission('admin')
  async restore(
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      mapClient(await this.lifecycle.restore(id, body))
    )
  }
}
