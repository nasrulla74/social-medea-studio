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

import { ServicesService } from './services.service'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { success } from '../common/api-response'

@Controller('services')
@WorkspaceAccess()
export class ServicesController {
  constructor(
    @Inject(ServicesService)
    private readonly services: ServicesService
  ) {}

  @Get()
  @WorkspacePermission('read')
  async list(@Query() query: unknown) {
    return success(
      await this.services.listServices(query)
    )
  }

  @Get(':id')
  @WorkspacePermission('read')
  async get(@Param('id') id: string) {
    return success(
      await this.services.getService(id)
    )
  }

  @Post()
  @WorkspacePermission('admin')
  async create(@Body() body: unknown) {
    return success(
      await this.services.saveService(body)
    )
  }

  @Patch(':id')
  @WorkspacePermission('admin')
  async update(
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      await this.services.saveService(body, id)
    )
  }

  @Patch(':id/archive')
  @WorkspacePermission('admin')
  async archive(@Param('id') id: string) {
    return success(
      await this.services.archiveService(id, true)
    )
  }

  @Post(':id/restore')
  @WorkspacePermission('admin')
  async restore(@Param('id') id: string) {
    return success(
      await this.services.archiveService(id, false)
    )
  }
}

@Controller('service-packages')
@WorkspaceAccess()
export class ServicePackagesController {
  constructor(
    @Inject(ServicesService)
    private readonly services: ServicesService
  ) {}

  @Get()
  @WorkspacePermission('read')
  async list(@Query() query: unknown) {
    return success(
      await this.services.listPackages(query)
    )
  }

  @Get(':id')
  @WorkspacePermission('read')
  async get(@Param('id') id: string) {
    return success(
      await this.services.getPackage(id)
    )
  }

  @Post()
  @WorkspacePermission('admin')
  async create(@Body() body: unknown) {
    return success(
      await this.services.savePackage(body)
    )
  }

  @Patch(':id')
  @WorkspacePermission('admin')
  async update(
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      await this.services.savePackage(body, id)
    )
  }

  @Patch(':id/archive')
  @WorkspacePermission('admin')
  async archive(@Param('id') id: string) {
    return success(
      await this.services.archivePackage(id, true)
    )
  }

  @Post(':id/restore')
  @WorkspacePermission('admin')
  async restore(@Param('id') id: string) {
    return success(
      await this.services.archivePackage(id, false)
    )
  }
}
