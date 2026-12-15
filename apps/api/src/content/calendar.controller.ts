import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Inject,
  NotFoundException,
  Post,
} from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { postLimits, postText, localMinute, shiftDay, type Platform } from '@social-medea/shared-types'
import { DatabaseService } from '../database/database.service'
import { WorkspacePermission } from '../common/context/workspace-permissions'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { getWorkspaceId, getUserId } from '../common/context/workspace-context'
import { validate } from '../common/validation/validate'
import { success } from '../common/api-response'

const zone = z
  .string()
  .max(80)
  .regex(/^[A-Za-z][A-Za-z0-9_+\-/]*$/)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: value })
      return true
    } catch {
      return false
    }
  })
const date = z.iso.date().refine((d) => d >= '2000-01-01' && d < '2200-01-01')
const minute = z.strictObject({
  day: date,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  zone,
  lead: z.int().min(0).max(720),
})
const version = z.strictObject({ id: z.uuid(), revision: z.int().positive() })
const platform = z.enum(Object.keys(postLimits) as [Platform, ...Platform[]])
export const schedule = minute.extend({
  ...version.shape,
  platforms: z
    .array(platform)
    .min(1)
    .max(7)
    .refine((p) => new Set(p).size === p.length),
  repeat: z.enum(['once', 'daily', 'weekly', 'monthly']),
  count: z.int().min(1).max(52),
})
const stale = () =>
  new ConflictException('Schedule changed or locked for publishing. Check delivery history and refresh.')
async function protect<T>(write: () => Promise<T>) {
  try {
    return await write()
  } catch (e) {
    if (e && typeof e === 'object' && 'code' in e && e.code === 'P2002')
      throw new ConflictException(
        'A slot already exists for this brand, platform and minute. No changes were saved.',
      )
    throw e
  }
}
// Try offsets on both sides of a clock transition, then round-trip each candidate.
export function instant(day: string, time: string, tz: string) {
  const target = day + 'T' + time
  const wall = Date.parse(target + 'Z')
  const valid = new Set<number>()
  for (const delta of [-86400000, 0, 86400000]) {
    const probe = wall + delta
    const offset = Date.parse(localMinute(new Date(probe), tz) + 'Z') - probe
    if (localMinute(new Date(wall - offset), tz) === target) valid.add(wall - offset)
  }
  if (valid.size !== 1)
    throw new BadRequestException('Skipped or ambiguous local time on ' + day + '. Choose another time.')
  return new Date([...valid][0])
}
function timing(q: z.infer<typeof minute>) {
  const startsAt = instant(q.day, q.time, q.zone)
  if (startsAt.getTime() <= Date.now()) throw new BadRequestException('Choose a future time.')
  return { startsAt, deadline: new Date(startsAt.getTime() - q.lead * 3600000), zone: q.zone }
}
export function expand(q: z.infer<typeof schedule>) {
  if (q.repeat === 'once' && q.count !== 1) throw new BadRequestException('Choose one occurrence.')
  return Array.from({ length: q.count }, (_, i) => {
    let day = shiftDay(q.day, i * (q.repeat === 'weekly' ? 7 : 1))
    if (q.repeat === 'monthly') {
      const end = new Date(q.day + 'T00:00Z')
      end.setUTCMonth(end.getUTCMonth() + i + 1, 0)
      end.setUTCDate(Math.min(end.getUTCDate(), Number(q.day.slice(-2))))
      day = end.toISOString().slice(0, 10)
    }
    if (day >= '2200-01-01') throw new BadRequestException('Date out of range.')
    return timing({ ...q, day })
  })
}
const details = {
  id: true,
  revision: true,
  caption: true,
  hashtags: true,
  platform: true,
  day: true,
  brandId: true,
  status: true,
  asset: { select: { archived: true } },
  brand: { select: { archivedAt: true, client: { select: { archivedAt: true } } } },
} as const
function blocked(
  p: {
    brand: { archivedAt: Date | null; client: { archivedAt: Date | null } }
    asset: { archived: boolean } | null
    caption: string
    hashtags: string
  },
  target: string,
) {
  if (p.brand.archivedAt || p.brand.client.archivedAt) return 'Archived brand or client'
  if (p.asset?.archived) return 'Archived media'
  if (Array.from(postText(p)).length > postLimits[target as Platform])
    return 'Caption exceeds ' + target + ' limit'
  return null
}
@WorkspaceAccess()
@Controller('calendar')
export class CalendarController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  @Post('post')
  @WorkspacePermission('read')
  async post(@Body() raw: unknown) {
    const { id } = validate(z.strictObject({ id: z.uuid() }), raw)
    const post = await this.db.contentPost.findFirst({
      where: { id, workspaceId: getWorkspaceId() },
      include: {
        asset: { select: { id: true, name: true, mime: true, archived: true, thumbnail: true } },
      },
    })
    if (!post) throw new NotFoundException('Post unavailable.')
    return success(post)
  }
  @Post('range')
  @WorkspacePermission('read')
  async range(@Body() raw: unknown) {
    const q = validate(
      z.strictObject({
        first: date,
        last: date,
        zone,
        brandId: z.uuid().optional(),
        campaignId: z.uuid().optional(),
        platform: platform.optional(),
      }),
      raw,
    )
    if (q.last < q.first || q.last > shiftDay(q.first, 41))
      throw new BadRequestException('Select up to six weeks.')
    const scope = { workspaceId: getWorkspaceId(), brandId: q.brandId, platform: q.platform }
    const [slots, plans] = await this.db.$transaction([
      this.db.publicationSlot.findMany({
        where: {
          ...scope,
          post: q.campaignId ? { campaignId: q.campaignId } : undefined,
          startsAt: { gte: new Date(shiftDay(q.first, -1)), lt: new Date(shiftDay(q.last, 2)) },
        },
        include: { post: { select: details }, delivery: { select: { status: true } } },
        orderBy: { startsAt: 'asc' },
        take: 1501,
      }),
      this.db.contentPost.findMany({
        where: {
          ...scope,
          campaignId: q.campaignId,
          day: { gte: q.first, lte: q.last },
          slots: { none: {} },
        },
        select: details,
        take: 1501,
      }),
    ])
    if (slots.length > 1500 || plans.length > 1500)
      throw new BadRequestException('Narrow the calendar by brand, platform or date.')
    return success([
      ...plans.map((p) => ({
        id: p.id,
        postId: p.id,
        revision: p.revision,
        day: p.day,
        caption: p.caption.slice(0, 180),
        platform: p.platform,
        brandId: p.brandId,
        status: p.status,
        startsAt: null,
        deadline: null,
        zone: null,
        series: null,
        blocked: blocked(p, p.platform),
      })),
      ...slots
        .map(({ post, updatedBy, updatedAt, workspaceId, ...s }) => ({
          ...s,
          day: localMinute(s.startsAt, q.zone).slice(0, 10),
          caption: post.caption.slice(0, 180),
          status: post.status,
          blocked: blocked(post, s.platform),
        }))
        .filter((s) => s.day >= q.first && s.day <= q.last),
    ])
  }
  @Post('schedule')
  @WorkspacePermission('admin')
  async create(@Body() raw: unknown) {
    const q = validate(schedule, raw)
    const workspaceId = getWorkspaceId()
    const dates = expand(q)
    const series = randomUUID()
    return success(
      await protect(() =>
        this.db.$transaction(
          async (tx) => {
            const post = await tx.contentPost.findFirst({
              where: { id: q.id, workspaceId, revision: q.revision },
              select: details,
            })
            if (!post) throw stale()
            for (const target of q.platforms) {
              const reason = blocked(post, target)
              if (reason) throw new BadRequestException(reason)
            }
            return tx.publicationSlot.createMany({
              data: dates.flatMap((t) =>
                q.platforms.map((platform) => ({
                  ...t,
                  platform,
                  series,
                  postId: post.id,
                  workspaceId,
                  brandId: post.brandId,
                  updatedBy: getUserId(),
                })),
              ),
            })
          },
          { isolationLevel: 'Serializable' },
        ),
      ),
    )
  }
  @Post('move')
  @WorkspacePermission('admin')
  async move(@Body() raw: unknown) {
    const { id, revision, ...q } = validate(minute.extend(version.shape), raw)
    const result = await protect(() =>
      this.db.publicationSlot.updateMany({
        where: { workspaceId: getWorkspaceId(), id, revision, delivery: null },
        data: { ...timing(q), revision: { increment: 1 }, updatedBy: getUserId() },
      }),
    )
    if (!result.count) throw stale()
    return success(result)
  }
  @Post('cancel')
  @WorkspacePermission('admin')
  async cancel(@Body() raw: unknown) {
    const v = validate(version, raw)
    const result = await this.db.publicationSlot.deleteMany({
      where: { workspaceId: getWorkspaceId(), ...v, delivery: null },
    })
    if (!result.count) throw stale()
    return success(result)
  }
}
