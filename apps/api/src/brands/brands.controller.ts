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

import { BrandsService } from './brands.service'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { success } from '../common/api-response'

@Controller('brand-studio')
@WorkspaceAccess()
export class StudioController {
  constructor(@Inject(BrandsService) private readonly brands: BrandsService) {}

  @Post('knowledge')
  @WorkspacePermission('read')
  async knowledge(@Body() input: unknown) {
    return success(await this.brands.knowledge(input))
  }

  @Post('knowledge/save')
  @WorkspacePermission('write')
  async saveKnowledge(@Body() input: unknown) {
    return success(await this.brands.saveKnowledge(input))
  }

  @Post('analyze')
  @WorkspacePermission('admin')
  async analyze(@Body() input: unknown) {
    return success(await this.brands.analyze(input))
  }

  @Get()
  @WorkspacePermission('read')
  async directory() {
    return success(await this.brands.directory())
  }
}

@Controller('clients/:clientId/brands')
@WorkspaceAccess()
export class BrandsController {
  constructor(
    @Inject(BrandsService)
    private readonly brands: BrandsService
  ) {}

  @Get()
  @WorkspacePermission('read')
  async list(
    @Param('clientId') clientId: string,
    @Query() query: unknown
  ) {
    return success(await this.brands.list(clientId, query))
  }

  @Get(':id')
  @WorkspacePermission('read')
  async get(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(await this.brands.get(clientId, id))
  }

  @Post()
  @WorkspacePermission('write')
  async create(
    @Param('clientId') clientId: string,
    @Body() body: unknown
  ) {
    return success(await this.brands.save(clientId, body))
  }

  @Patch(':id')
  @WorkspacePermission('write')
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
  @WorkspacePermission('admin')
  async archive(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.brands.archive(clientId, id, true)
    )
  }

  @Post(':id/restore')
  @WorkspacePermission('admin')
  async restore(
    @Param('clientId') clientId: string,
    @Param('id') id: string
  ) {
    return success(
      await this.brands.archive(clientId, id, false)
    )
  }
}
