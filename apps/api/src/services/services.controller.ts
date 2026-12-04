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

import { ServicesService } from './services.service'
import { DevelopmentGuard } from '../common/context/development.guard'
import { success } from '../common/api-response'

@Controller('services')
@UseGuards(DevelopmentGuard)
export class ServicesController {
  constructor(
    @Inject(ServicesService)
    private readonly services: ServicesService
  ) {}

  @Get()
  async list(@Query() query: unknown) {
    return success(
      await this.services.listServices(query)
    )
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return success(
      await this.services.getService(id)
    )
  }

  @Post()
  async create(@Body() body: unknown) {
    return success(
      await this.services.saveService(body)
    )
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      await this.services.saveService(body, id)
    )
  }

  @Patch(':id/archive')
  async archive(@Param('id') id: string) {
    return success(
      await this.services.archiveService(id, true)
    )
  }

  @Post(':id/restore')
  async restore(@Param('id') id: string) {
    return success(
      await this.services.archiveService(id, false)
    )
  }
}

@Controller('service-packages')
@UseGuards(DevelopmentGuard)
export class ServicePackagesController {
  constructor(
    @Inject(ServicesService)
    private readonly services: ServicesService
  ) {}

  @Get()
  async list(@Query() query: unknown) {
    return success(
      await this.services.listPackages(query)
    )
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return success(
      await this.services.getPackage(id)
    )
  }

  @Post()
  async create(@Body() body: unknown) {
    return success(
      await this.services.savePackage(body)
    )
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    return success(
      await this.services.savePackage(body, id)
    )
  }

  @Patch(':id/archive')
  async archive(@Param('id') id: string) {
    return success(
      await this.services.archivePackage(id, true)
    )
  }

  @Post(':id/restore')
  async restore(@Param('id') id: string) {
    return success(
      await this.services.archivePackage(id, false)
    )
  }
}
