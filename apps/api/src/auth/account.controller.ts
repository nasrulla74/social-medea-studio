import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Headers,
  Inject,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common'
import { z } from 'zod'
import { randomBytes } from 'node:crypto'
import { success } from '../common/api-response'
import { DatabaseService } from '../database/database.service'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { WorkspacePermission } from '../common/context/workspace-permissions'
import { getWorkspaceContext } from '../common/context/workspace-context'
import { AuthService } from './auth.service'
import { LoginAttemptService } from './login-attempt.service'
import { hashPassword, verifyPassword, hashToken } from './auth.crypto'

const email = z.email().max(254).toLowerCase()
const password = z.string().min(16).max(256)
const name = z.string().trim().min(2).max(100)
const code = z.string().regex(/^[a-f0-9]{48}$/)
const role = z.enum(['admin', 'manager', 'member', 'viewer'])
const operation = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('sessions') }),
  z.strictObject({ op: z.literal('revoke'), id: z.uuid().nullable() }),
  z.strictObject({ op: z.literal('password'), current: z.string().min(1).max(256), password }),
  z.strictObject({ op: z.literal('recovery'), current: z.string().min(1).max(256) }),
  z.strictObject({ op: z.literal('recover'), email, code, password }),
  z.strictObject({ op: z.literal('join'), email, code, password: z.string().min(1).max(256), name }),
])
const workspaceFields = {
  name,
  timezone: z
    .string()
    .max(100)
    .refine((v) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: v })
        return true
      } catch {
        return false
      }
    }),
  currencyCode: z.string().regex(/^[A-Z]{3}$/),
  languageCode: z.string().regex(/^[a-z]{2,3}$/),
}
const management = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('invite'), email, role }),
  z.strictObject({ op: z.literal('cancel'), id: z.uuid() }),
  z.strictObject({ op: z.literal('member'), id: z.uuid(), role, active: z.boolean() }),
  z.strictObject({ op: z.literal('edit'), ...workspaceFields }),
  z.strictObject({
    op: z.literal('create'),
    ...workspaceFields,
    slug: z
      .string()
      .min(3)
      .max(80)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  }),
])
function invalid(): never {
  throw new UnauthorizedException('Check credentials or request a new code.')
}
function token() {
  return randomBytes(24).toString('hex')
}

@Controller('auth/account')
export class AccountController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(LoginAttemptService) private readonly attempts: LoginAttemptService,
  ) {}
  @Post()
  @Header('Cache-Control', 'no-store')
  async act(
    @Body() body: unknown,
    @Headers('authorization') header: string,
    @Req() req: { ip?: string },
  ) {
    const parsed = operation.safeParse(body)
    if (!parsed.success) throw new BadRequestException()
    const action = parsed.data
    if (action.op === 'recover' || action.op === 'join') {
      await this.attempts.consume('account:' + action.email, req.ip ?? 'unknown')
      const user = await this.db.user.findUnique({ where: { email: action.email } })
      const hash = hashToken(action.code)
      if (action.op === 'recover') {
        if (!user?.isActive || user.recoveryHash !== hash) invalid()
        const passwordHash = await hashPassword(action.password)
        await this.db.$transaction(async (tx) => {
          const used = await tx.user.updateMany({
            where: { id: user.id, recoveryHash: hash, isActive: true },
            data: { passwordHash, recoveryHash: null },
          })
          if (!used.count) invalid()
          await tx.authSession.updateMany({
            where: { userId: user.id, revokedAt: null },
            data: { revokedAt: new Date() },
          })
        })
      } else {
        const invite = await this.db.workspaceInvite.findUnique({
          where: { tokenHash: hash },
          include: { workspace: { select: { isActive: true } } },
        })
        if (
          !invite?.workspace.isActive ||
          invite.email !== action.email ||
          invite.expiresAt <= new Date()
        )
          invalid()
        if (
          user &&
          (!user.isActive ||
            !user.passwordHash ||
            !(await verifyPassword(user.passwordHash, action.password)))
        )
          invalid()
        if (!user && action.password.length < 16) throw new BadRequestException()
        const passwordHash = user ? null : await hashPassword(action.password)
        await this.db.$transaction(async (tx) => {
          const consumed = await tx.workspaceInvite.deleteMany({
            where: { id: invite.id, tokenHash: hash, expiresAt: { gt: new Date() } },
          })
          if (!consumed.count) invalid()
          const member =
            user ??
            (await tx.user.create({ data: { name: action.name, email: action.email, passwordHash } }))
          await tx.workspaceMembership.create({
            data: { workspaceId: invite.workspaceId, userId: member.id, role: invite.role },
          })
          await tx.teamEvent.create({ data: {
            workspaceId: invite.workspaceId, actorId: member.id, subjectId: member.id,
            summary: 'Invitation accepted · ' + invite.role,
          } })
        })
      }
      return success({ ok: true })
    }
    const { sub: userId, sid } = await this.auth.authenticate(header)
    const others = { userId, id: { not: sid }, revokedAt: null }
    if (action.op === 'sessions') {
      const rows = await this.db.authSession.findMany({
        where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true, deviceName: true, createdAt: true, lastUsedAt: true, expiresAt: true },
        orderBy: { lastUsedAt: 'desc' },
      })
      return success({ sessions: rows.map((row) => ({ ...row, current: row.id === sid })) })
    }
    if (action.op === 'revoke') {
      if (action.id === sid) throw new BadRequestException()
      await this.db.authSession.updateMany({
        where: action.id ? { ...others, id: action.id } : others,
        data: { revokedAt: new Date() },
      })
      return success({ ok: true })
    }
    await this.attempts.consume('security:' + userId, req.ip ?? 'unknown')
    const user = await this.db.user.findUniqueOrThrow({ where: { id: userId } })
    if (!user.passwordHash || !(await verifyPassword(user.passwordHash, action.current))) invalid()
    const recovery = action.op === 'recovery' ? token() : null
    const change =
      action.op === 'password'
        ? { passwordHash: await hashPassword(action.password), recoveryHash: null }
        : { recoveryHash: hashToken(recovery!) }
    await this.db.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: { id: userId, passwordHash: user.passwordHash, isActive: true },
        data: change,
      })
      if (!updated.count) invalid()
      if (!recovery) await tx.authSession.updateMany({ where: others, data: { revokedAt: new Date() } })
    })
    return success(recovery ? { code: recovery } : { ok: true })
  }
}

@Controller('workspace-admin')
@WorkspaceAccess()
export class WorkspaceAdminController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  @Get()
  @WorkspacePermission('admin')
  @Header('Cache-Control', 'no-store')
  async list() {
    const { workspaceId } = getWorkspaceContext()
    const members = await this.db.workspaceMembership.findMany({
      where: { workspaceId },
      select: { user: { select: { name: true, id: true, email: true } }, role: true, isActive: true },
      orderBy: { createdAt: 'asc' },
    })
    const invites = await this.db.workspaceInvite.findMany({
      where: { workspaceId, expiresAt: { gt: new Date() } },
      select: { id: true, email: true, role: true, expiresAt: true },
    })
    return success({ members, invites })
  }
  @Post()
  @WorkspacePermission('owner')
  @Header('Cache-Control', 'no-store')
  async manage(@Body() body: unknown) {
    const parsed = management.safeParse(body)
    if (!parsed.success) throw new BadRequestException()
    const a = parsed.data
    const { workspaceId, userId } = getWorkspaceContext()
    if (a.op === 'invite') {
      if (
        await this.db.workspaceMembership.findFirst({ where: { workspaceId, user: { email: a.email } } })
      )
        throw new ConflictException('Already a member.')
      const code = token()
      const data = {
        role: a.role,
        tokenHash: hashToken(code),
        expiresAt: new Date(Date.now() + 48 * 3600000),
      }
      await this.db.$transaction(async tx => {
        const invite = await tx.workspaceInvite.upsert({
        where: { workspaceId_email: { workspaceId, email: a.email } },
        update: data,
        create: { ...data, workspaceId, email: a.email },
      })
        await tx.teamEvent.create({ data: { workspaceId, actorId: userId, subjectId: invite.id,
          summary: 'Invitation issued · ' + a.role } })
      })
      return success({ code })
    }
    if (a.op === 'cancel') await this.db.$transaction(async tx => {
      const deleted = await tx.workspaceInvite.deleteMany({ where: { workspaceId, id: a.id } })
      if (deleted.count) await tx.teamEvent.create({ data: {
        workspaceId, actorId: userId, subjectId: a.id, summary: 'Invitation cancelled',
      } })
    })
    if (a.op === 'member') {
      if (a.id === userId) throw new BadRequestException()
      await this.db.$transaction(async tx => {
      const result = await tx.workspaceMembership.updateMany({
        where: { workspaceId, userId: a.id, role: { not: 'owner' } },
        data: { role: a.role, isActive: a.active },
      })
      if (!result.count) throw new BadRequestException()
      if (!a.active || a.role !== 'admin') {
        await tx.contentPost.updateMany({ where: { workspaceId, reviewerId: a.id }, data: { reviewerId: null } })
      }
      if (!a.active) await tx.client.updateMany({
        where: { workspaceId, accountManagerId: a.id }, data: { accountManagerId: null, updatedBy: userId },
      })
      await tx.teamEvent.create({ data: { workspaceId, actorId: userId, subjectId: a.id,
        recipientId: a.id, summary: 'Membership · ' + a.role + (a.active ? ' · active' : ' · deactivated') } })
      })
    }
    if (a.op === 'edit' || a.op === 'create') {
      const data = {
        name: a.name,
        timezone: a.timezone,
        currencyCode: a.currencyCode,
        languageCode: a.languageCode,
      }
      if (a.op === 'edit') await this.db.workspace.update({ where: { id: workspaceId }, data })
      else {
        if (await this.db.workspace.findUnique({ where: { slug: a.slug } }))
          throw new ConflictException()
        await this.db.workspace.create({
          data: {
            ...data,
            slug: a.slug,
            memberships: { create: { userId, role: 'owner' } },
            counters: {
              create: ['client', 'brand', 'service', 'package'].map((key) => ({ key, value: 0 })),
            },
          },
        })
      }
    }
    return success({ ok: true })
  }
}
