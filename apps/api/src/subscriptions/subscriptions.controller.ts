import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  Inject,
  UseGuards,
} from '@nestjs/common'

import { SubscriptionsService } from './subscriptions.service'
import { DevelopmentGuard } from '../common/context/development.guard'
import { success } from '../common/api-response'

@Controller('clients/:clientId/subscriptions')
@UseGuards(DevelopmentGuard)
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
