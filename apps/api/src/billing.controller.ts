import { randomUUID } from 'node:crypto'
import { BadRequestException, Body, ConflictException, Controller, Inject, Post } from '@nestjs/common'
import { z } from 'zod'
import { localMinute, shiftDay } from '@social-medea/shared-types'
import { DatabaseService } from './database/database.service'
import { WorkspacePermission } from './common/context/workspace-permissions'
import { WorkspaceAccess } from './common/context/workspace-access.decorator'
import { getWorkspaceId, getUserId } from './common/context/workspace-context'
import { validate } from './common/validation/validate'
import { success } from './common/api-response'
const day = z.iso.date().refine((d) => d >= '2000-01-01' && d < '2200-01-01')
const amount = z.int().positive().max(2000000000)
const label = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[^\r\n]+$/)
export const billingInput = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('list') }),
  z.strictObject({
    op: z.literal('charge'),
    clientId: z.uuid(),
    reference: z.string().regex(/^[A-Z0-9][A-Z0-9._-]{0,47}$/),
    label,
    amount,
    currency: z.string().regex(/^[A-Z]{3}$/),
    issued: day,
    due: day,
  }),
  z.strictObject({ op: z.literal('renew'), id: z.uuid(), revision: z.iso.datetime(), issued: day }),
  z.strictObject({
    op: z.literal('pay'),
    id: z.uuid(),
    previous: z.int().nonnegative(),
    amount,
    day,
    receipt: label,
  }),
])
const iso = (d: Date) => d.toISOString().slice(0, 10)
export function advance(date: Date, anchor: Date, cycle: string) {
  if (cycle === 'weekly') return new Date(shiftDay(iso(date), 7))
  const months = new Map([
    ['monthly', 1],
    ['quarterly', 3],
    ['semi_annually', 6],
    ['annually', 12],
  ]).get(cycle)
  if (!months) throw new BadRequestException('Unsupported cycle.')
  const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0))
  end.setUTCDate(Math.min(anchor.getUTCDate(), end.getUTCDate()))
  return end
}
const changed = () => new ConflictException('Record changed or unavailable. Refresh Billing.')
@WorkspaceAccess()
@Controller('billing')
export class BillingController {
  constructor(@Inject(DatabaseService) private db: DatabaseService) {}
  @Post()
  @WorkspacePermission('admin')
  async run(@Body() raw: unknown) {
    const q = validate(billingInput, raw),
      workspaceId = getWorkspaceId(),
      createdBy = getUserId()
    try {
      return await this.db.$transaction(
        async (tx) => {
          const w = await tx.workspace.findUniqueOrThrow({
            where: { id: workspaceId },
            select: { timezone: true },
          })
          const today = localMinute(new Date(), w.timezone).slice(0, 10)
          if (q.op === 'list') {
            const clients = await tx.client.findMany({
              where: { workspaceId, archivedAt: null },
              select: { id: true, name: true, currencyCode: true },
              orderBy: { name: 'asc' },
            })
            const subscriptions = await tx.clientSubscription.findMany({
              where: {
                workspaceId,
                status: 'active',
                archivedAt: null,
                client: { archivedAt: null },
                billingCycle: { not: 'one_time' },
              },
              select: {
                id: true,
                name: true,
                clientId: true,
                price: true,
                currencyCode: true,
                billingCycle: true,
                nextBillingDate: true,
                currentPeriodStart: true,
                startDate: true,
                endDate: true,
                updatedAt: true,
                autoRenew: true,
              },
              orderBy: { nextBillingDate: 'asc' },
            })
            const invoices = await tx.billingInvoice.findMany({
              where: { workspaceId },
              include: { payments: { orderBy: { day: 'desc' } } },
              orderBy: [{ issued: 'desc' }, { createdAt: 'desc' }],
            })
            const runs = await tx.workflowRun.findMany({
              where: { workspaceId, billingId: { not: null } },
              select: { reference: true, stage: true, moveId: true },
            })
            const costs = await tx.campaign.findMany({
              where: { workspaceId },
              select: {
                clientId: true,
                currency: true,
                brand: { select: { client: { select: { name: true } } } },
                expenses: { where: { voided: false }, select: { amount: true } },
              },
            })
            return success({
              today,
              clients,
              subscriptions,
              invoices,
              runs,
              costs: costs.map((c) => ({
                clientId: c.clientId,
                name: c.brand.client.name,
                currency: c.currency,
                amount: c.expenses.reduce((a, e) => a + e.amount, 0),
              })),
            })
          }
          if (q.op === 'pay') {
            const invoice = await tx.billingInvoice.findFirst({ where: { workspaceId, id: q.id } })
            if (!invoice || invoice.paid !== q.previous) throw changed()
            if (q.day > today || q.day < invoice.issued || invoice.paid + q.amount > invoice.amount)
              throw new BadRequestException('Check payment date and remaining balance.')
            if (
              !(
                await tx.billingInvoice.updateMany({
                  where: { workspaceId, id: q.id, paid: q.previous },
                  data: { paid: { increment: q.amount } },
                })
              ).count
            )
              throw changed()
            await tx.billingPayment.create({
              data: {
                invoiceId: q.id,
                receipt: q.receipt.toUpperCase(),
                day: q.day,
                amount: q.amount,
                createdBy,
              },
            })
            return success(true)
          }
          if (q.issued > today) throw new BadRequestException('Cannot issue future invoices.')
          if (q.op === 'charge') {
            const client = await tx.client.findFirst({
              where: { workspaceId, id: q.clientId, archivedAt: null },
            })
            if (!client || q.due < q.issued) throw new BadRequestException('Check client and due date.')
            await tx.billingInvoice.create({
              data: {
                workspaceId,
                clientId: client.id,
                customer: client.name,
                createdBy,
                reference: 'INV-' + q.reference,
                source: 'manual:' + q.reference,
                label: q.label,
                issued: q.issued,
                due: q.due,
                amount: q.amount,
                currency: q.currency,
              },
            })
          } else {
            const s = await tx.clientSubscription.findFirst({
              where: {
                workspaceId,
                id: q.id,
                status: 'active',
                archivedAt: null,
                client: { archivedAt: null },
                updatedAt: new Date(q.revision),
              },
              include: { client: { select: { name: true } } },
            })
            const date = s?.nextBillingDate ?? (s?.currentPeriodStart ? null : s?.startDate)
            if (
              !s ||
              !date ||
              iso(date) !== q.issued ||
              (s.startDate && date < s.startDate) ||
              (s.endDate && date > s.endDate)
            )
              throw changed()
            const price = s.price.times(100).toNumber()
            if (!amount.safeParse(price).success)
              throw new BadRequestException('Check subscription price.')
            const first = await tx.billingInvoice.findFirst({
              where: { workspaceId, source: { startsWith: s.id + ':' } },
              orderBy: { issued: 'asc' },
              select: { issued: true },
            })
            const next = advance(date, first ? new Date(first.issued) : date, s.billingCycle)
            const stop = !s.autoRenew || !!(s.endDate && next > s.endDate)
            if (
              !(
                await tx.clientSubscription.updateMany({
                  where: { workspaceId, id: s.id, updatedAt: s.updatedAt },
                  data: {
                    currentPeriodStart: date,
                    currentPeriodEnd:
                      s.endDate && s.endDate < next ? s.endDate : new Date(shiftDay(iso(next), -1)),
                    nextBillingDate: stop ? null : next,

                    updatedBy: createdBy,
                  },
                })
              ).count
            )
              throw changed()
            await tx.billingInvoice.create({
              data: {
                workspaceId,
                clientId: s.clientId,
                customer: s.client.name,
                createdBy,
                reference: 'INV-' + randomUUID().slice(0, 12).toUpperCase(),
                source: s.id + ':' + q.issued,
                label: s.name,
                issued: q.issued,
                due: shiftDay(q.issued, 14),
                amount: price,
                currency: s.currencyCode,
              },
            })
          }
          return success(true)
        },
        { isolationLevel: 'RepeatableRead' },
      )
    } catch (e) {
      if (e instanceof Error && 'code' in e) {
        if (e.code === 'P2002')
          throw new ConflictException('Duplicate invoice, period or payment reference.')
        if (e.code === 'P2034') throw changed()
      }
      throw e
    }
  }
}
