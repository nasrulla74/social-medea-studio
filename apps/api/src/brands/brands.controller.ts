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

import { BrandsService } from './brands.service'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { success } from '../common/api-response'

@Controller('clients/:clientId/brands')
@WorkspaceAccess()
export class BrandsController {
  constructor(
    @Inject(BrandsService)
    private readonly brands: BrandsService
  ) {}

  @Get()
  async list(
    @Param('clientId') clientId: string,
    @Query() query: unknown
  ) {
    return success(await this.brands.list(clientId, query))
  }

  @Get(':id')
  async get(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(await this.brands.get(clientId, id))
  }

  @Post()
  async create(
    @Param('clientId') clientId: string,
    @Body() body: unknown
  ) {
    return success(await this.brands.save(clientId, body))
  }

  @Patch(':id')
  async update(
    @Param('clientId') clientId: string,
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      await this.brands.save(clientId, body, id)
    )
  }

  @Patch(':id/archive')
  async archive(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.brands.archive(clientId, id, true)
    )
  }

  @Post(':id/restore')
  async restore(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.brands.archive(clientId, id, false)
    )
  }
}
