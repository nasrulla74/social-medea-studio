import { success } from '../common/api-response'
import { BadRequestException, Body, ConflictException, Controller, Inject, Post } from '@nestjs/common'
import { z } from 'zod'
import { postLimits, shiftDay, type Platform } from '@social-medea/shared-types'
import { DatabaseService } from '../database/database.service'
import { WorkspacePermission } from '../common/context/workspace-permissions'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { getWorkspaceId, getUserId } from '../common/context/workspace-context'
import { validate } from '../common/validation/validate'
import { aggregate, periods } from './report'
const day = z.iso.date().refine((d) => d >= '2000-01-01' && d < '2200-01-01')
export const filters = z
  .strictObject({
    start: day,
    end: day,
    clientId: z.uuid().optional(),
    brandId: z.uuid().optional(),
    campaignId: z.uuid().optional(),
  })
  .refine((q) => q.end >= q.start && q.end <= shiftDay(q.start, 365))
const value = z.int().min(0).max(2000000000)
export const entry = z
  .strictObject({
    brandId: z.uuid(),
    campaignId: z.uuid().nullable(),
    day,
    platform: z.enum(Object.keys(postLimits) as [Platform, ...Platform[]]),
    impressions: value,
    likes: value,
    comments: value,
    shares: value,
    clicks: value,
    conversions: value,
    revenue: value.nullable(),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .nullable(),
    previous: z.strictObject({ id: z.uuid(), revision: z.int().positive() }).optional(),
  })
  .refine((q) => q.revenue === null || !!(q.campaignId && q.currency))
const fields = {
  id: true,
  brandId: true,
  campaignId: true,
  day: true,
  platform: true,
  impressions: true,
  likes: true,
  comments: true,
  shares: true,
  clicks: true,
  conversions: true,
  revenue: true,
  revision: true,
}
const conflict = () =>
  new ConflictException('Entry already exists or has changed. Refresh and edit the saved row.')
@WorkspaceAccess()
@Controller('analytics')
export class AnalyticsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  @Post('options')
  @WorkspacePermission('read')
  async options(@Body() raw: unknown) {
    validate(z.strictObject({}), raw)
    const workspaceId = getWorkspaceId()
    const [brands, campaigns] = await this.db.$transaction([
      this.db.brand.findMany({
        where: { workspaceId },
        select: {
          id: true,
          name: true,
          archivedAt: true,
          clientId: true,
          client: { select: { name: true, archivedAt: true } },
        },
        orderBy: { name: 'asc' },
      }),
      this.db.campaign.findMany({
        where: { workspaceId },
        select: { id: true, name: true, brandId: true, archived: true, currency: true },
        orderBy: { name: 'asc' },
      }),
    ])
    return success({
      brands: brands.map((b) => ({
        id: b.id,
        name: b.name,
        clientId: b.clientId,
        client: b.client.name,
        archived: !!(b.archivedAt || b.client.archivedAt),
      })),
      campaigns,
    })
  }
  @Post('entries')
  @WorkspacePermission('read')
  async entries(@Body() raw: unknown) {
    const q = validate(z.strictObject({ range: filters, page: z.int().min(0).max(100000) }), raw)
    const { brandId, clientId, campaignId, start, end } = q.range
    const items = await this.db.dailyMetric.findMany({
      where: {
        workspaceId: getWorkspaceId(),
        brandId,
        brand: clientId ? { clientId } : undefined,
        campaignId,
        day: { gte: start, lte: end },
      },
      orderBy: [{ day: 'desc' }, { id: 'asc' }],
      take: 21,
      skip: q.page * 20,
      select: fields,
    })
    return success({ items: items.slice(0, 20), more: items.length > 20 })
  }
  @Post('save')
  @WorkspacePermission('write')
  async save(@Body() raw: unknown) {
    const { previous, currency, ...data } = validate(entry, raw)
    const workspaceId = getWorkspaceId(),
      updatedBy = getUserId()
    const { brandId, campaignId, day, platform } = data
    const key = { workspaceId, brandId, campaignId, day, platform, scope: campaignId ?? '' }
    try {
      return await this.db.$transaction(
        async (tx) => {
          const brand = await tx.brand.findFirst({
            where: { workspaceId, id: brandId, archivedAt: null, client: { archivedAt: null } },
            select: { id: true },
          })
          if (!brand) throw new BadRequestException('Choose an active brand.')
          if (
            campaignId &&
            !(await tx.campaign.findFirst({
              where: {
                workspaceId,
                brandId,
                id: campaignId,
                archived: false,
                currency: currency ?? undefined,
              },
              select: { id: true },
            }))
          )
            throw new BadRequestException('Refresh and check the campaign, brand and currency.')
          if (previous) {
            const result = await tx.dailyMetric.updateMany({
              where: { ...key, ...previous },
              data: { ...data, updatedBy, revision: { increment: 1 } },
            })
            if (!result.count) throw conflict()
          } else await tx.dailyMetric.create({ data: { ...key, ...data, updatedBy } })
          return success(true)
        },
        { isolationLevel: 'Serializable' },
      )
    } catch (e) {
      if (e && typeof e === 'object' && 'code' in e && ['P2002', 'P2034'].includes(String(e.code)))
        throw conflict()
      throw e
    }
  }
  @Post('report')
  @WorkspacePermission('read')
  async report(@Body() raw: unknown) {
    const { start, end, brandId, clientId, campaignId } = validate(filters, raw)
    const workspaceId = getWorkspaceId()
    const { previousStart } = periods(start, end)
    const window = { gte: new Date(shiftDay(previousStart, -1)), lt: new Date(shiftDay(end, 2)) }
    return this.db.$transaction(
      async (tx) => {
        const w = await tx.workspace.findUniqueOrThrow({
          where: { id: workspaceId },
          select: { timezone: true },
        })
        const brands = await tx.brand.findMany({
          where: {
            workspaceId,
            clientId,
            id: brandId,
            campaigns: campaignId ? { some: { id: campaignId } } : undefined,
          },
          select: { id: true, name: true, clientId: true, client: { select: { name: true } } },
        })
        const scope = { workspaceId, brandId: { in: brands.map((b) => b.id) } }
        const take = 50001
        const posts = await tx.contentPost.findMany({
          where: { ...scope, campaignId, createdAt: window },
          select: { brandId: true, campaignId: true, platform: true, createdAt: true, status: true },
          take,
        })
        const deliveries = await tx.metaDelivery.findMany({
          where: { ...scope, due: window },
          select: { postId: true, brandId: true, platform: true, due: true, status: true },
          take,
        })
        const metrics = await tx.dailyMetric.findMany({
          where: { ...scope, campaignId, day: { gte: previousStart, lte: end } },
          select: fields,
          take,
        })
        const campaigns = await tx.campaign.findMany({
          where: { ...scope, id: campaignId },
          select: {
            id: true,
            name: true,
            brandId: true,
            start: true,
            end: true,
            currency: true,
            budget: true,
            metric: true,
            actual: true,
            target: true,
          },
          orderBy: { name: 'asc' },
          take,
        })
        const expenses = await tx.campaignExpense.findMany({
          where: { campaign: { ...scope, id: campaignId }, voided: false },
          select: { campaignId: true, day: true, amount: true },
          take,
        })
        if ([posts, deliveries, metrics, campaigns, expenses].some((rows) => rows.length === take))
          throw new BadRequestException('Narrow the report by brand, campaign or dates.')
        const links = new Map<string, string | null>()
        const ids = [...new Set(deliveries.map((d) => d.postId))]
        for (let i = 0; i < ids.length; i += 5000) {
          const rows = await tx.contentPost.findMany({
            where: { ...scope, id: { in: ids.slice(i, i + 5000) } },
            select: { id: true, campaignId: true },
          })
          for (const r of rows) links.set(r.id, r.campaignId)
        }
        const jobs = deliveries
          .map((d) => ({ ...d, campaignId: links.get(d.postId) ?? null }))
          .filter((d) => !campaignId || d.campaignId === campaignId)
        return success(
          aggregate({
            zone: w.timezone,
            start,
            end,
            brands,
            campaigns,
            expenses,
            posts,
            metrics,
            deliveries: jobs,
          }),
        )
      },
      { isolationLevel: 'RepeatableRead', timeout: 15000 },
    )
  }
}
