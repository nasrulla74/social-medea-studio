import { Injectable, NotFoundException } from '@nestjs/common'
import type { CanActivate } from '@nestjs/common'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { IncomingMessage } from 'node:http'

type PreviewRequest = Pick<IncomingMessage, 'method' | 'url' | 'headers'>
type PreviewResponse = {
  setHeader(name: string, value: string): void
  status(code: number): PreviewResponse
  json(body: { code: string; message: string }): void
}
type Next = (error?: unknown) => void

export function syntheticPreviewEnabled() {
  return process.env.NODE_ENV === 'test' && process.env.NEXUS_SYNTHETIC_PREVIEW_ENABLED === 'true'
}

@Injectable()
export class SyntheticPreviewEnabledGuard implements CanActivate {
  canActivate() {
    if (!syntheticPreviewEnabled()) throw new NotFoundException()
    return true
  }
}

function isPreviewRequest(request: PreviewRequest) {
  return request.method === 'POST' && /^\/api\/v1\/gateway\/preview\/?(?:\?|$)/i.test(request.url ?? '')
}

function hasMediaType(request: PreviewRequest, mediaType: string) {
  return request.headers['content-type']?.split(';', 1)[0]?.trim().toLowerCase() === mediaType
}

function previewHttpError(response: PreviewResponse, status: number, code: string, message: string) {
  response.setHeader('Cache-Control', 'no-store')
  response.status(status).json({ code, message })
}

export function configureSyntheticPreviewBody(app: NestExpressApplication) {
  app.use((request: PreviewRequest, response: PreviewResponse, next: Next) => {
    if (!isPreviewRequest(request)) return next()
    if (!syntheticPreviewEnabled()) {
      return previewHttpError(response, 404, 'NOT_FOUND', 'Not found.')
    }
    if (!hasMediaType(request, 'application/json')) {
      return previewHttpError(response, 415, 'PREVIEW_MEDIA_TYPE', 'The synthetic preview requires JSON.')
    }
    next()
  })

  app.useBodyParser('json', {
    limit: '2kb',
    inflate: false,
    type: isPreviewRequest,
  })

  app.use((error: unknown, request: PreviewRequest, response: PreviewResponse, next: Next) => {
    if (!isPreviewRequest(request)) return next(error)
    const status = (error as { status?: number } | null)?.status
    if (status === 413) {
      return previewHttpError(response, 413, 'PREVIEW_TOO_LARGE', 'The synthetic preview request is too large.')
    }
    if (status === 415) {
      return previewHttpError(response, 415, 'PREVIEW_MEDIA_TYPE', 'The synthetic preview requires uncompressed JSON.')
    }
    if (status === 400) {
      return previewHttpError(response, 400, 'INVALID_PREVIEW', 'A valid synthetic preview request is required.')
    }
    next(error)
  })
}

export function isDefaultJsonRequest(request: PreviewRequest) {
  return !isPreviewRequest(request) && hasMediaType(request, 'application/json')
}

export function isDefaultFormRequest(request: PreviewRequest) {
  return !isPreviewRequest(request) && hasMediaType(request, 'application/x-www-form-urlencoded')
}
