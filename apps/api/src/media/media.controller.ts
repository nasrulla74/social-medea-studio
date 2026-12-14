import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Header,
  Inject,
  NotFoundException,
  Post,
} from '@nestjs/common'
import { mediaLimit, mediaMime } from '@social-medea/shared-types'
import { z } from 'zod'
import { DatabaseService } from '../database/database.service'
import { WorkspacePermission } from '../common/context/workspace-permissions'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { getWorkspaceContext, getWorkspaceId } from '../common/context/workspace-context'
import { validate } from '../common/validation/validate'
import { success } from '../common/api-response'
import { seal } from '../ai/credentials'
import { credentials, destination, objectKey, probe, scope, sign, verify } from './r2'

const identity = z.strictObject({ id: z.uuid() })
const metadata = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^\\/:*?"<>|\x00-\x1F]+$/),
  folder: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[^\\/\x00-\x1F]+$/),
  tags: z.array(z.string().trim().min(1).max(50)).max(30),
})
export const prepare = metadata.extend({
  brandId: z.uuid(),
  size: z.int().positive().max(mediaLimit),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  md5: z.string().regex(/^[A-Za-z0-9+/]{22}==$/),
  thumbnail: z.string().max(20000).base64().startsWith('/9j/').nullable(),
})
const fields = {
  id: true,
  name: true,
  clientId: true,
  brandId: true,
  mime: true,
  size: true,
  folder: true,
  tags: true,
  createdAt: true,
  favorite: true,
  archived: true,
  thumbnail: true,
} as const
const event = (action: string) => ({ create: { action, userId: getWorkspaceContext().userId } })
@Controller('media')
@WorkspaceAccess()
export class MediaController {
  constructor(@Inject(DatabaseService) private db: DatabaseService) {}
  private async store() {
    const s = await this.db.mediaStorage.findUnique({ where: { workspaceId: getWorkspaceId() } })
    if (!s) throw new BadRequestException('Configure Cloudflare R2 first.')
    return s
  }
  private async asset(id: string, ready = true) {
    const a = await this.db.mediaAsset.findFirst({ where: { workspaceId: getWorkspaceId(), id, ready } })
    if (!a) throw new NotFoundException('Asset unavailable. Refresh the library.')
    return a
  }
  @Post('configure')
  @WorkspacePermission('admin')
  async configure(@Body() raw: unknown) {
    const workspaceId = getWorkspaceId()
    const input = validate(destination.extend({ keys: credentials }), raw)
    const s = { workspaceId, account: input.account, bucket: input.bucket }
    const existing = await this.db.mediaStorage.findUnique({ where: { workspaceId } })
    if (existing && scope(existing) !== scope(s))
      throw new ConflictException('Storage is pinned. Rotate keys for the same bucket.')
    const credential = seal(JSON.stringify(input.keys), scope(s))
    await probe({ ...s, credential })
    if (existing) await this.db.mediaStorage.update({ where: { workspaceId }, data: { credential } })
    else await this.db.mediaStorage.create({ data: { ...s, credential } })
    return success(true)
  }
  @Post('test')
  @WorkspacePermission('admin')
  async test() {
    await probe(await this.store())
    return success(true)
  }
  @Post('list')
  @WorkspacePermission('read')
  async list(@Body() raw: unknown) {
    const workspaceId = getWorkspaceId()
    const q = validate(
      z.strictObject({
        brandId: z.uuid().optional(),
        clientId: z.uuid().optional(),
        search: z.string().max(150),
        folder: z.string().max(80),
        kind: z.enum(['', 'image', 'video', 'document']),
        favorite: z.boolean(),
        archived: z.boolean(),
        page: z.int().min(0).max(100000),
      }),
      raw,
    )
    const search = q.search.trim()
    const where = {
      workspaceId,
      ready: true,
      archived: q.archived,
      brandId: q.brandId,
      clientId: q.clientId,
      folder: q.folder || undefined,
      favorite: q.favorite || undefined,
      ...(q.kind
        ? q.kind === 'document'
          ? { NOT: [{ mime: { startsWith: 'image/' } }, { mime: { startsWith: 'video/' } }] }
          : { mime: { startsWith: q.kind + '/' } }
        : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { folder: { contains: search, mode: 'insensitive' as const } },
              { tags: { has: search.toLowerCase() } },
            ],
          }
        : {}),
    }
    const [storage, items, total, usage, folders] = await Promise.all([
      this.db.mediaStorage.findUnique({
        where: { workspaceId },
        select: { account: true, bucket: true },
      }),
      this.db.mediaAsset.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: q.page * 36,
        take: 36,
        select: fields,
      }),
      this.db.mediaAsset.count({ where }),
      this.db.mediaAsset.aggregate({
        where: { workspaceId, ready: true },
        _sum: { size: true },
        _count: true,
      }),
      this.db.mediaAsset.groupBy({
        by: ['folder'],
        where: { workspaceId, ready: true, brandId: q.brandId, clientId: q.clientId },
        orderBy: { folder: 'asc' },
      }),
    ])
    return success({
      storage,
      items,
      total,
      usage: usage._sum.size ?? 0,
      count: usage._count,
      folders: folders.map((f) => f.folder),
    })
  }
  @Post('prepare')
  @WorkspacePermission('write')
  @Header('Cache-Control', 'no-store')
  async upload(@Body() raw: unknown) {
    const data = validate(prepare, raw)
    const mime = mediaMime(data.name)
    if (!mime) throw new BadRequestException('Unsupported file type.')
    const s = await this.store(),
      workspaceId = s.workspaceId
    const brand = await this.db.brand.findFirst({
      where: { id: data.brandId, workspaceId, archivedAt: null, client: { archivedAt: null } },
      select: { clientId: true },
    })
    if (!brand) throw new NotFoundException('Select a current brand.')
    const a = await this.db.mediaAsset.upsert({
      where: { workspaceId_brandId_sha256: { workspaceId, brandId: data.brandId, sha256: data.sha256 } },
      update: {},
      create: { ...data, workspaceId, clientId: brand.clientId, mime },
    })
    if (a.ready)
      throw new ConflictException(
        'Duplicate in this brand: ' + a.name + (a.archived ? ' (archived)' : ''),
      )
    if (a.md5 !== data.md5 || a.size !== data.size) throw new ConflictException('Conflicting upload.')
    return success({ id: a.id, ...sign(s, 'PUT', objectKey(a), a) })
  }
  @Post('finish')
  @WorkspacePermission('write')
  async finish(@Body() raw: unknown) {
    const a = await this.asset(validate(identity, raw).id, false)
    await verify(await this.store(), a)
    return success(
      await this.db.mediaAsset.update({
        where: { id: a.id, workspaceId: a.workspaceId, ready: false },
        data: { ready: true, events: event('Uploaded') },
        select: fields,
      }),
    )
  }
  @Post('access')
  @WorkspacePermission('read')
  @Header('Cache-Control', 'no-store')
  async access(@Body() raw: unknown) {
    const { id, action } = validate(
      identity.extend({ action: z.enum(['Preview', 'Download', 'Edit image']) }),
      raw,
    )
    const a = await this.asset(id)
    const ticket = sign(await this.store(), 'GET', objectKey(a))
    await this.db.mediaAsset.update({
      where: { id, workspaceId: a.workspaceId },
      data: { events: event(action + ' requested') },
    })
    return success({ ...ticket, size: a.size, sha256: a.sha256 })
  }
  @Post('history')
  @WorkspacePermission('read')
  async history(@Body() raw: unknown) {
    const { id } = validate(identity, raw)
    return success(
      await this.db.mediaEvent.findMany({
        where: { assetId: id, asset: { workspaceId: getWorkspaceId() } },
        select: { action: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    )
  }
  @Post('edit')
  @WorkspacePermission('write')
  async edit(@Body() raw: unknown) {
    const { id, ...changes } = validate(
      z.union([
        metadata.extend(identity.shape),
        identity.extend({ favorite: z.boolean() }),
        identity.extend({ archived: z.boolean() }),
      ]),
      raw,
    )
    const a = await this.asset(id)
    if ('name' in changes && mediaMime(changes.name) !== a.mime)
      throw new BadRequestException('Keep the original file type.')
    const action =
      'archived' in changes
        ? changes.archived
          ? 'Archived'
          : 'Restored'
        : 'favorite' in changes
          ? changes.favorite
            ? 'Starred'
            : 'Unstarred'
          : 'Updated details'
    return success(
      await this.db.mediaAsset.update({
        where: { id, workspaceId: a.workspaceId },
        data: { ...changes, events: event(action) },
        select: fields,
      }),
    )
  }
}
