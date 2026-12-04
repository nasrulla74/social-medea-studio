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

import { SocialAccountsService } from './social-accounts.service'
import { DevelopmentGuard } from '../common/context/development.guard'
import { success } from '../common/api-response'

@Controller('clients/:clientId/social-accounts')
@UseGuards(DevelopmentGuard)
export class SocialAccountsController {
  constructor(
    @Inject(SocialAccountsService)
    private readonly accounts: SocialAccountsService
  ) {}

  @Get()
  async list(
    @Param('clientId') clientId: string,
    @Query() query: unknown
  ) {
    return success(
      await this.accounts.list(clientId, query)
    )
  }

  @Get(':id')
  async get(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.accounts.get(clientId, id)
    )
  }

  @Post()
  async create(
    @Param('clientId') clientId: string,
    @Body() body: unknown
  ) {
    return success(
      await this.accounts.save(clientId, body)
    )
  }

  @Patch(':id')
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
  async archive(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.accounts.archive(clientId, id, true)
    )
  }

  @Post(':id/restore')
  async restore(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.accounts.archive(clientId, id, false)
    )
  }
}
