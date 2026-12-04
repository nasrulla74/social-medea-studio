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
  async list(@Query() query: Record<string, unknown>) {
    return success(await this.directory.list(query))
  }

  @Get('statistics')
  async statistics() {
    return success(await this.directory.statistics())
  }

  @Get(':id/overview')
  async getOverview(@Param('id') id: string) {
    return success(await this.overview.get(id))
  }

  @Get(':id')
  async getClient(@Param('id') id: string) {
    return success(
      mapClient(await this.clients.find(id))
    )
  }

  @Post()
  async createClient(@Body() body: unknown) {
    return success(
      mapClient(await this.clients.create(body))
    )
  }

  @Patch(':id')
  async updateClient(
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      mapClient(await this.clients.update(id, body))
    )
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      mapClient(await this.lifecycle.updateStatus(id, body))
    )
  }

  @Patch(':id/archive')
  async archive(
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      mapClient(await this.lifecycle.archive(id, body))
    )
  }

  @Post(':id/restore')
  async restore(
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      mapClient(await this.lifecycle.restore(id, body))
    )
  }
}
