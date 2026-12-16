import 'reflect-metadata'
import type { NestExpressApplication } from '@nestjs/platform-express'
import 'dotenv/config'

import { NestFactory } from '@nestjs/core'
import { Logger } from '@nestjs/common'

import {
  configureSyntheticPreviewBody, isDefaultFormRequest, isDefaultJsonRequest,
} from './gateway/synthetic-preview-http'
import { AppModule } from './app.module'
import { loadEnvironment } from './config/environment'

async function bootstrap(): Promise<void> {
  const environment = loadEnvironment()

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    logger: ['error', 'warn', 'log'],
  })

  configureSyntheticPreviewBody(app)
  app.useBodyParser('json', {
    limit: '15mb',
    inflate: false,
    type: request => request.url === '/api/v1/workflows' && request.method === 'POST' &&
      request.headers['content-type']?.split(';')[0] === 'application/json',
  })
  app.useBodyParser('json', { type: isDefaultJsonRequest })
  app.useBodyParser('urlencoded', { extended: true, type: isDefaultFormRequest })

  if (
    process.env.NODE_ENV === 'development' &&
    process.env.HOST === '127.0.0.1' &&
    process.env.ENABLE_DEVELOPMENT_API === 'true'
  ) {
    app.enableCors({
      origin: [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
      ],
      methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
      allowedHeaders: [
        'Accept',
        'Content-Type',
        'Authorization',
        'X-Social-Medea-Client', 'X-Workspace-Id',
      ],
      credentials: false,
      maxAge: 600,
    })
  }

  const trustedProxies = (
    process.env.TRUSTED_PROXY_NETWORKS ?? ''
  )
    .split(',')
    .map(value => value.trim())
    .filter(Boolean)

  if (
    trustedProxies.some(value =>
      ['*', 'true', '0.0.0.0/0', '::/0'].includes(value)
    )
  ) {
    throw new Error('Unsafe trusted proxy configuration.')
  }

  app.getHttpAdapter().getInstance().set(
    'trust proxy',
    trustedProxies.length ? trustedProxies : false
  )

  app.getHttpAdapter().getInstance().disable(
    'x-powered-by'
  )

  app.setGlobalPrefix('api/v1')
  app.enableShutdownHooks()

  await app.listen(
    environment.PORT,
    environment.HOST
  )

  Logger.log(
    `API running at http://${environment.HOST}:${environment.PORT}/api/v1`,
    'Bootstrap'
  )
}

bootstrap().catch(() => {
  Logger.error(
    'API startup failed. Check environment and database availability.',
    'Bootstrap'
  )

  process.exitCode = 1
})
