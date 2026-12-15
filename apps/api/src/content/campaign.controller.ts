import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Inject,
  NotFoundException,
  Post,
} from '@nestjs/common'
import { z } from 'zod'
import { campaignStates, postLimits, type Platform } from '@social-medea/shared-types'
import { DatabaseService } from '../database/database.service'
import { WorkspacePermission } from '../common/context/workspace-permissions'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { getWorkspaceId, getUserId } from '../common/context/workspace-context'
import { validate } from '../common/validation/validate'
import { success } from '../common/api-response'

const identity = z.strictObject({ id: z.uuid() })
const version = identity.extend({ revision: z.int().positive() })
const amount = z.int().min(0).max(2000000000)
const text = (n: number) =>
  z
    .string()
    .trim()
    .max(n)
    .refine((v) => !v.includes('\0'))
const required = (n: number) => text(n).refine(Boolean)
const platform = z.enum(Object.keys(postLimits) as [Platform, ...Platform[]])
export const campaignInput = z
  .strictObject({
    previous: version.optional(),
    brandId: z.uuid(),
    name: required(120),
    objective: required(350),
    audience: text(350),
    brief: text(1500),
    platforms: z
      .array(platform)
      .min(1)
      .max(7)
      .refine((a) => new Set(a).size === a.length),
    start: z.iso.date(),
    end: z.iso.date(),
    status: z.enum(campaignStates),
    budget: amount,
    currency: z.string().regex(/^[A-Z]{3}$/),
    metric: required(60),
    target: amount,
    actual: amount,
  })
  .refine((v) => v.start <= v.end, { message: 'End date must follow start date.' })
const filters = z.strictObject({ page: z.int().min(0).max(100000), search: text(100) })
const postFields = {
  id: true,
  day: true,
  caption: true,
  status: true,
  platform: true,
  _count: { select: { slots: true } },
} as const
const stale = () => new ConflictException('Campaign changed or unavailable. Refresh before continuing.')
const increment = { revision: { increment: 1 } }
const options = { id: true, brandId: true, name: true, archived: true }
@WorkspaceAccess()
@Controller('campaigns')
export class CampaignController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  @Post('options')
  @WorkspacePermission('read')
  async options(@Body() raw: unknown) {
    validate(z.strictObject({}), raw)
    return success(
      await this.db.campaign.findMany({
        where: { workspaceId: getWorkspaceId() },
        select: options,
        orderBy: { name: 'asc' },
      }),
    )
  }
  @Post('list')
  @WorkspacePermission('read')
  async list(@Body() raw: unknown) {
    const q = validate(
      filters.extend({
        brandId: z.uuid().optional(),
        status: z.enum(campaignStates).optional(),
        archived: z.boolean(),
        platform: platform.optional(),
      }),
      raw,
    )
    const workspaceId = getWorkspaceId()
    const items = await this.db.campaign.findMany({
      where: {
        workspaceId,
        brandId: q.brandId,
        archived: q.archived,
        status: q.status,
        platforms: q.platform ? { has: q.platform } : undefined,
        name: { contains: q.search, mode: 'insensitive' },
      },
      select: {
        ...options,
        status: true,
        start: true,
        end: true,
        budget: true,
        currency: true,
        _count: { select: { posts: true } },
      },
      orderBy: [{ start: 'desc' }, { id: 'asc' }],
      take: 21,
      skip: q.page * 20,
    })
    const sums = await this.db.campaignExpense.groupBy({
      by: ['campaignId'],
      where: { campaignId: { in: items.map((i) => i.id) }, voided: false, campaign: { workspaceId } },
      _sum: { amount: true },
    })
    return success({
      items: items
        .slice(0, 20)
        .map((i) => ({ ...i, spent: sums.find((s) => s.campaignId === i.id)?._sum.amount ?? 0 })),
      more: items.length > 20,
    })
  }
  @Post('detail')
  @WorkspacePermission('read')
  async detail(@Body() raw: unknown) {
    const { id } = validate(identity, raw)
    const row = await this.db.campaign.findFirst({
      where: { id, workspaceId: getWorkspaceId() },
      include: {
        _count: { select: { metrics: { where: { revenue: { not: null } } } } },
        posts: { select: postFields, orderBy: [{ day: 'asc' }, { id: 'asc' }] },
        expenses: {
          select: { id: true, label: true, day: true, amount: true, voided: true },
          orderBy: [{ day: 'desc' }, { createdAt: 'desc' }],
        },
      },
    })
    if (!row) throw new NotFoundException('Campaign unavailable.')
    return success(row)
  }
  @Post('save')
  @WorkspacePermission('write')
  async save(@Body() raw: unknown) {
    const { previous, ...data } = validate(campaignInput, raw)
    const workspaceId = getWorkspaceId()
    const brand = await this.db.brand.findFirst({
      where: { workspaceId, id: data.brandId, archivedAt: null, client: { archivedAt: null } },
      select: { clientId: true },
    })
    if (!brand) throw new BadRequestException('Choose an active brand.')
    if (!previous)
      return success(
        await this.db.campaign.create({
          data: { ...data, ...brand, workspaceId },
          select: identityFields,
        }),
      )
    const updated = await this.db.campaign.updateMany({
      where: {
        ...previous,
        workspaceId,
        brandId: data.brandId,
        archived: false,
        OR: [
          { currency: data.currency },
          { expenses: { none: {} }, metrics: { none: { revenue: { not: null } } } },
        ],
      },
      data: { ...data, ...increment },
    })
    if (!updated.count) throw stale()
    return success({ id: previous.id })
  }
  @Post('archive')
  @WorkspacePermission('admin')
  async archive(@Body() raw: unknown) {
    const { archived, ...v } = validate(version.extend({ archived: z.boolean() }), raw)
    const result = await this.db.campaign.updateMany({
      where: { workspaceId: getWorkspaceId(), ...v, archived: !archived },
      data: { archived, ...increment },
    })
    if (!result.count) throw stale()
    return success(true)
  }
  @Post('candidates')
  @WorkspacePermission('write')
  async candidates(@Body() raw: unknown) {
    const q = validate(filters.extend(identity.shape), raw)
    const workspaceId = getWorkspaceId()
    const c = await this.db.campaign.findFirst({ where: { workspaceId, id: q.id, archived: false } })
    if (!c) throw stale()
    const items = await this.db.contentPost.findMany({
      where: {
        workspaceId,
        brandId: c.brandId,
        campaignId: null,
        caption: { contains: q.search, mode: 'insensitive' },
      },
      select: postFields,
      take: 11,
      skip: q.page * 10,
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    })
    return success({ items: items.slice(0, 10), more: items.length > 10 })
  }
  @Post('change')
  @WorkspacePermission('write')
  async change(@Body() raw: unknown) {
    const { id, revision, action } = validate(
      version.extend({
        action: z.discriminatedUnion('type', [
          z.strictObject({
            type: z.literal('expense'),
            day: z.iso.date(),
            label: required(160),
            amount: amount.positive(),
          }),
          z.strictObject({ type: z.literal('void'), expenseId: z.uuid() }),
          z.strictObject({ type: z.literal('link'), postId: z.uuid(), attach: z.boolean() }),
        ]),
      }),
      raw,
    )
    const workspaceId = getWorkspaceId()
    return this.db.$transaction(async (tx) => {
      const [c] = await tx.campaign.updateManyAndReturn({
        where: { workspaceId, id, revision, archived: false },
        data: increment,
      })
      if (!c) throw stale()
      if (action.type === 'expense') {
        await tx.campaignExpense.create({
          data: {
            campaignId: id,
            day: action.day,
            amount: action.amount,
            label: action.label,
            userId: getUserId(),
          },
        })
      } else if (action.type === 'void') {
        const result = await tx.campaignExpense.updateMany({
          where: { campaignId: id, id: action.expenseId, voided: false },
          data: { voided: true },
        })
        if (!result.count) throw stale()
      } else {
        const result = await tx.contentPost.updateMany({
          where: {
            id: action.postId,
            workspaceId,
            brandId: c.brandId,
            campaignId: action.attach ? null : id,
          },
          data: { campaignId: action.attach ? id : null },
        })
        if (!result.count)
          throw new ConflictException('Choose an unassigned post for this brand or refresh the list.')
      }
      return success(true)
    })
  }
}
const identityFields = { id: true }
