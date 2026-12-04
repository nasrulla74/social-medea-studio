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

import { SubscriptionsService } from './subscriptions.service'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { success } from '../common/api-response'

@Controller('clients/:clientId/subscriptions')
@WorkspaceAccess()
export class SubscriptionsController {
  constructor(
    @Inject(SubscriptionsService)
    private readonly service: SubscriptionsService
  ) {}

  @Get()
  async list(
    @Param('clientId') clientId: string,
    @Query() query: unknown
  ) {
    return success(
      await this.service.list(clientId, query)
    )
  }

  @Get(':id')
  async get(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.service.get(clientId, id)
    )
  }

  @Post()
  async create(
    @Param('clientId') clientId: string,
    @Body() body: unknown
  ) {
    return success(
      await this.service.save(clientId, body)
    )
  }

  @Patch(':id')
  async update(
    @Param('clientId') clientId: string,
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      await this.service.save(clientId, body, id)
    )
  }

  @Patch(':id/archive')
  async archive(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.service.archive(clientId, id, true)
    )
  }

  @Post(':id/restore')
  async restore(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.service.archive(clientId, id, false)
    )
  }
}
