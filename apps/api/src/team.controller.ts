import { BadRequestException, Body, ConflictException, Controller, Header, Inject, Post } from '@nestjs/common'
import { z } from 'zod'
import { DatabaseService } from './database/database.service'
import { WorkspacePermission } from './common/context/workspace-permissions'
import { WorkspaceAccess } from './common/context/workspace-access.decorator'
import { getWorkspaceContext } from './common/context/workspace-context'
import { validate } from './common/validation/validate'
import { success } from './common/api-response'

const target = { id: z.uuid(), previous: z.uuid().nullable(), userId: z.uuid().nullable() }
export const assignment = z.discriminatedUnion('kind', [
  z.strictObject({ ...target, kind: z.literal('client'), updatedAt: z.iso.datetime() }),
  z.strictObject({ ...target, kind: z.literal('review'), revision: z.int().positive() }),
])
const changed = () => new ConflictException('Assignment changed or unavailable. Refresh Team.')
const empty = z.strictObject({})

@Controller('team')
@WorkspaceAccess()
export class TeamController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Post('count')
  @WorkspacePermission('read')
  async count(@Body() raw: unknown) {
    validate(empty, raw)
    const { workspaceId, userId } = getWorkspaceContext()
    return success(await this.db.teamEvent.count({ where: { workspaceId, recipientId: userId, readAt: null } }))
  }

  @Post('inbox')
  @WorkspacePermission('read')
  @Header('Cache-Control', 'no-store')
  async inbox(@Body() raw: unknown) {
    validate(empty, raw)
    const { workspaceId, userId } = getWorkspaceContext()
    const where = { workspaceId, recipientId: userId }
    const [unread, events, clients, reviews] = await this.db.$transaction([
      this.db.teamEvent.count({ where: { ...where, readAt: null } }),
      this.db.teamEvent.findMany({ where, select: { id:true, summary:true, createdAt:true, readAt:true },
        orderBy: { createdAt: 'desc' }, take: 50 }),
      this.db.client.findMany({ where: { workspaceId, accountManagerId: userId, archivedAt: null },
        select: { id: true, name: true, code: true }, orderBy: { name: 'asc' } }),
      this.db.contentPost.findMany({ where: { workspaceId, reviewerId: userId, status: 'review' },
        select: { id: true, platform: true, day: true, caption: true, brand: { select: { name: true } } },
        orderBy: { day: 'asc' } }),
    ])
    return success({ unread, events, clients, reviews })
  }

  @Post('read')
  @WorkspacePermission('read')
  async read(@Body() raw: unknown) {
    const { id, through } = validate(z.strictObject({ id: z.uuid().optional(), through: z.iso.datetime() }), raw)
    const { workspaceId, userId } = getWorkspaceContext()
    await this.db.teamEvent.updateMany({
      where: { workspaceId, recipientId: userId, id, readAt: null, createdAt: { lte: new Date(through) } },
      data: { readAt: new Date() },
    })
    return success(true)
  }

  @Post('directory')
  @WorkspacePermission('admin')
  async directory(@Body() raw: unknown) {
    validate(empty, raw)
    const { workspaceId } = getWorkspaceContext()
    const [people, clients, reviews] = await this.db.$transaction([
      this.db.workspaceMembership.findMany({ where: { workspaceId, isActive: true, user: { isActive: true } },
        select: { role: true, user: { select: { id: true, name: true, email: true } } } }),
      this.db.client.findMany({ where: { workspaceId, archivedAt: null }, orderBy: { name: 'asc' },
        select: { id: true, code: true, name: true, accountManagerId: true, updatedAt: true } }),
      this.db.contentPost.findMany({ where: { workspaceId, status: 'review' }, orderBy: { day: 'asc' },
        select: { id: true, platform: true, caption: true, day: true, revision: true, reviewerId: true,
          brand: { select: { name: true } } } }),
    ])
    return success({ people, clients, reviews })
  }

  @Post('assign')
  @WorkspacePermission('admin')
  async assign(@Body() raw: unknown) {
    const q = validate(assignment, raw)
    const { workspaceId, userId: actorId, role } = getWorkspaceContext()
    if (q.kind === 'review' && q.previous && q.previous !== actorId && role !== 'owner')
      throw new BadRequestException('Only the assigned reviewer or owner can reassign this review.')
    if (q.previous === q.userId) throw new BadRequestException('Select a different assignee.')
    await this.db.$transaction(async tx => {
      const person = q.userId ? await tx.workspaceMembership.findFirst({
        where: { workspaceId, userId: q.userId, isActive: true, user: { isActive: true } },
        select: { role: true, user: { select: { name: true } } },
      }) : null
      if (q.userId && (!person || (q.kind === 'review' && !['owner','admin'].includes(person.role))))
        throw new BadRequestException('Select an eligible active workspace member.')
      let label: string
      if (q.kind === 'client') {
        const [row] = await tx.client.updateManyAndReturn({
          where: { workspaceId, id: q.id, archivedAt: null, accountManagerId: q.previous, updatedAt: new Date(q.updatedAt) },
          data: { accountManagerId: q.userId, updatedBy: actorId },
          select: { code: true, name: true },
        })
        if (!row) throw changed()
        label = 'Client ' + row.code + ' · ' + row.name
      } else {
        const [row] = await tx.contentPost.updateManyAndReturn({
          where: { workspaceId, id: q.id, status: 'review', revision: q.revision, reviewerId: q.previous },
          data: { reviewerId: q.userId },
          select: { platform: true, day: true, caption: true },
        })
        if (!row) throw changed()
        label = 'Review ' + row.platform + ' · ' + row.day + ' · ' + row.caption.slice(0, 70)
      }
      const common = { workspaceId, actorId, subjectId: q.id }
      await tx.teamEvent.create({ data: { ...common, recipientId: q.userId,
        summary: label + (person ? ' assigned to ' + person.user.name : ' unassigned') } })
      if (q.previous) await tx.teamEvent.create({ data: { ...common, recipientId: q.previous,
        summary: 'No longer assigned · ' + label } })
    }, { isolationLevel: 'Serializable' })
    return success(true)
  }

  @Post('history')
  @WorkspacePermission('admin')
  async history(@Body() raw: unknown) {
    const { page } = validate(z.strictObject({ page: z.int().min(0).max(1000000) }), raw)
    const { workspaceId } = getWorkspaceContext()
    const rows = await this.db.teamEvent.findMany({ where: { workspaceId },
      select: { id: true, summary: true, actorId: true, subjectId: true, createdAt: true, recipientId:true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: page * 30, take: 31 })
    const people = await this.db.workspaceMembership.findMany({
      where: { workspaceId },
      select: { user: { select: { id: true, name: true } } },
    })
    const names = new Map(people.map(p => [p.user.id,p.user.name] as const))
    return success({ more: rows.length > 30, items: rows.slice(0,30).map(r => ({
      ...r, actor: names.get(r.actorId) ?? r.actorId, recipient: r.recipientId && names.get(r.recipientId),
    })) })
  }
}
