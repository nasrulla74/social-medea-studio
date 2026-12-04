import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common'

import { DatabaseService } from '../database/database.service'

@Controller('health')
export class HealthController {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService
  ) {}

  @Get()
  async check() {
    const healthy = await this.database.isHealthy()

    if (!healthy) {
      throw new ServiceUnavailableException({
        status: 'unavailable',
        database: 'disconnected',
      })
    }

    return {
      status: 'ok',
      service: 'social-medea-api',
      version: '0.1.0',
      database: 'connected',
      timestamp: new Date().toISOString(),
    }
  }
}
