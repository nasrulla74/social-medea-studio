import { Body, Controller, Inject, Post } from '@nestjs/common'
import { z } from 'zod'
import { localMinute, shiftDay } from '@social-medea/shared-types'
import { DatabaseService } from './database/database.service'
import { WorkspacePermission } from './common/context/workspace-permissions'
import { WorkspaceAccess } from './common/context/workspace-access.decorator'
import { getWorkspaceContext } from './common/context/workspace-context'
import { validate } from './common/validation/validate'
import { success } from './common/api-response'
const day = z.iso.date().refine((d) => d >= '2000-01-01' && d < '2200-01-01')
export const range = z
  .strictObject({ start: day, end: day })
  .refine((q) => q.start <= q.end && q.end <= shiftDay(q.start, 365))
// First local minute on or after the date, even when clocks skip midnight.
export function boundary(day: string, zone: string) {
  const middle = Date.parse(day) / 60000
  let low = middle - 1440,
    high = middle + 1440
  while (low < high) {
    const m = Math.floor((low + high) / 2)
    if (localMinute(new Date(m * 60000), zone).slice(0, 10) < day) low = m + 1
    else high = m
  }
  return new Date(low * 60000)
}
@WorkspaceAccess()
@Controller('dashboard')
export class DashboardController {
  constructor(@Inject(DatabaseService) private db: DatabaseService) {}
  @Post()
  @WorkspacePermission('read')
  async report(@Body() raw: unknown) {
    const { start, end } = validate(range, raw)
    const { workspaceId, role } = getWorkspaceContext()
    const admin = role === 'owner' || role === 'admin'
    const db = this.db
    const { timezone: zone } = await db.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      select: { timezone: true },
    })
    const now = new Date(),
      today = localMinute(now, zone).slice(0, 10),
      week = shiftDay(today, 7)
    const period = { gte: boundary(start, zone), lt: boundary(shiftDay(end, 1), zone) }
    const dates = { gte: start, lte: end }
    const upcoming = { workspaceId, startsAt: { gte: now, lt: boundary(week, zone) } }
    const attention = { workspaceId, status: { in: ['failed', 'unknown'] } }
    const [clients, pending, scheduled, slots, failed, alerts, published, campaigns, posts, changes] =
      await Promise.all([
        db.client.count({ where: { workspaceId, archivedAt: null, status: 'active' } }),
        db.contentPost.count({ where: { workspaceId, status: 'review' } }),
        db.publicationSlot.count({ where: upcoming }),
        db.publicationSlot.findMany({
          where: upcoming,
          orderBy: { startsAt: 'asc' },
          take: 8,
          select: {
            startsAt: true,
            platform: true,
            delivery: { select: { status: true } },
            post: { select: { status: true, brand: { select: { name: true } } } },
          },
        }),
        db.metaDelivery.count({ where: attention }),
        db.metaDelivery.findMany({
          where: attention,
          orderBy: { updatedAt: 'desc' },
          take: 5,
          select: { name: true, platform: true, status: true, due: true },
        }),
        db.metaDelivery.count({ where: { workspaceId, due: period, status: 'published' } }),
        db.campaign.findMany({
          where: { workspaceId, archived: false, start: { lte: end }, end: { gte: start } },
          orderBy: { updatedAt: 'desc' },
          take: 8,
          select: {
            name: true,
            metric: true,
            actual: true,
            target: true,
            currency: true,
            expenses: { where: { day: dates, voided: false }, select: { amount: true } },
          },
        }),
        db.contentPost.findMany({
          where: { workspaceId, updatedAt: period },
          orderBy: { updatedAt: 'desc' },
          take: 8,
          select: { updatedAt: true, platform: true, status: true, brand: { select: { name: true } } },
        }),
        db.campaign.findMany({
          where: { workspaceId, updatedAt: period },
          orderBy: { updatedAt: 'desc' },
          take: 8,
          select: { updatedAt: true, name: true, status: true },
        }),
      ])
    const activity = [
      ...posts.map((p) => ({
        at: p.updatedAt,
        label: p.brand.name + ' · ' + p.platform + ' · ' + p.status,
      })),
      ...changes.map((c) => ({ at: c.updatedAt, label: 'Campaign · ' + c.name + ' · ' + c.status })),
    ]
      .sort((a, b) => +b.at - +a.at)
      .slice(0, 8)
    let business = null
    if (admin) {
      const active = { workspaceId, status: 'active', archivedAt: null, client: { archivedAt: null } }
      const until = new Date(week)
      const [subscriptions, renewals, issued, outstanding, receipts, usage] = await Promise.all([
        db.clientSubscription.count({ where: active }),
        db.clientSubscription.findMany({
          where: {
            ...active,
            OR: [
              { nextBillingDate: { lt: until } },
              { nextBillingDate: null, currentPeriodStart: null, startDate: { lt: until } },
            ],
          },
          orderBy: [{ nextBillingDate: 'asc' }, { startDate: 'asc' }],
          select: {
            name: true,
            nextBillingDate: true,
            startDate: true,
            endDate: true,
            client: { select: { name: true } },
          },
        }),
        db.billingInvoice.groupBy({
          by: ['currency'],
          where: { workspaceId, issued: dates },
          _sum: { amount: true },
        }),
        db.billingInvoice.groupBy({
          by: ['currency'],
          where: { workspaceId },
          _sum: { amount: true, paid: true },
        }),
        db.billingPayment.findMany({
          where: { invoice: { workspaceId }, day: dates },
          select: { amount: true, invoice: { select: { currency: true } } },
        }),
        db.aiGeneration.groupBy({
          by: ['provider', 'model', 'task'],
          where: { workspaceId, createdAt: period },
          _count: { _all: true },
        }),
      ])
      const paid = new Map<string, number>()
      for (const r of receipts)
        paid.set(r.invoice.currency, (paid.get(r.invoice.currency) ?? 0) + r.amount)
      business = {
        subscriptions,
        renewals: renewals
          .flatMap((s) => {
            const d = s.nextBillingDate ?? s.startDate
            return d && (!s.endDate || s.endDate >= d)
              ? [{ day: d.toISOString().slice(0, 10), name: s.client.name + ' · ' + s.name }]
              : []
          })
          .sort((a, b) => a.day.localeCompare(b.day))
          .slice(0, 8),
        balances: outstanding.map((r) => ({
          currency: r.currency,
          open: (r._sum.amount ?? 0) - (r._sum.paid ?? 0),
          issued: issued.find((v) => v.currency === r.currency)?._sum.amount ?? 0,
          paid: paid.get(r.currency) ?? 0,
        })),
        usage: usage.map((r) => ({
          name: [r.task, r.provider, r.model].join(' · '),
          count: r._count._all,
        })),
      }
    }
    return success({
      today,
      clients,
      pending,
      scheduled,
      failed,
      published,
      activity,
      alerts,
      business,
      slots: slots.map((s) => ({
        at: s.startsAt,
        name: s.post.brand.name + ' · ' + s.platform,
        status: s.delivery?.status ?? s.post.status,
      })),
      campaigns: campaigns.map(({ expenses, ...c }) => ({
        ...c,
        spend: expenses.reduce((sum, e) => sum + e.amount, 0),
      })),
    })
  }
}
