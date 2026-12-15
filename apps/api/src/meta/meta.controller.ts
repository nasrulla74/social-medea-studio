import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Inject,
  Post,
  Query,
} from '@nestjs/common'
import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { DatabaseService } from '../database/database.service'
import { WorkspacePermission } from '../common/context/workspace-permissions'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { getWorkspaceId, getUserId } from '../common/context/workspace-context'
import { validate } from '../common/validation/validate'
import { success } from '../common/api-response'
import { seal, unseal } from '../ai/credentials'
import { checkDelivery, tokenScope } from './worker'
import { discover, enabled, ready, loginURL, type Destination } from './graph'

const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const pairing = z.strictObject({
  code: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{24}$/),
})
const identity = z.strictObject({ id: z.uuid() })
const platform = z.enum(['Facebook', 'Instagram'])
const accountFields = {
  id: true,
  platform: true,
  brandId: true,
  name: true,
  target: true,
  expiresAt: true,
}
const scope = (f: { workspaceId: string; userId: string; id: string }) =>
  ['meta-flow', f.workspaceId, f.userId, f.id].join(':')
const unavailable = () => new ConflictException('Record changed. Refresh and check its status.')
@Controller('meta')
export class CallbackController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  @Get('callback')
  @Header('Cache-Control', 'no-store')
  @Header('Content-Type', 'text/plain; charset=utf-8')
  @Header('Referrer-Policy', 'no-referrer')
  async callback(@Query() query: unknown) {
    const q = z
      .object({ state: z.string().regex(/^[a-f0-9]{64}$/), code: z.string().min(1).max(4096) })
      .safeParse(query)
    const failed = 'Meta login incomplete or expired. Start again in Social Medea Studio.'
    if (!q.success) return failed
    try {
      const [flow] = await this.db.metaFlow.updateManyAndReturn({
        where: { id: digest(q.data.state), consumed: false, expiresAt: { gt: new Date() } },
        data: { consumed: true },
      })
      if (!flow) return failed
      const list = await discover(q.data.code)
      if (!list.length) return 'No accessible Pages found. Check Meta app permissions and Page access.'
      const code = randomBytes(12).toString('hex')
      await this.db.metaFlow.update({
        where: { id: flow.id },
        data: { pairing: digest(code), credential: seal(JSON.stringify(list), scope(flow)) },
      })
      return (
        'Social Medea Studio\n\nReturn to Social connections and paste this private pairing code. Do not share it.\n\n' +
        code
      )
    } catch {
      return failed
    }
  }
}
@Controller('meta')
@WorkspaceAccess()
export class MetaController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  @Post('start')
  @WorkspacePermission('admin')
  async start(@Body() raw: unknown) {
    validate(z.strictObject({}), raw)
    const state = randomBytes(32).toString('hex')
    const url = loginURL(state)
    const where = { workspaceId: getWorkspaceId(), userId: getUserId() }
    await this.db.$transaction([
      this.db.metaFlow.deleteMany({ where }),
      this.db.metaFlow.create({
        data: { ...where, id: digest(state), expiresAt: new Date(Date.now() + 600000) },
      }),
    ])
    return success(url)
  }
  private async pages(code: string) {
    const flow = await this.db.metaFlow.findFirst({
      where: {
        workspaceId: getWorkspaceId(),
        userId: getUserId(),
        pairing: digest(code),
        expiresAt: { gt: new Date() },
      },
    })
    if (!flow?.credential) throw new BadRequestException('Invalid or expired pairing code.')
    return { flow, list: JSON.parse(unseal(flow.credential, scope(flow))) as Destination[] }
  }
  @Post('pages')
  @WorkspacePermission('admin')
  async discoverPages(@Body() raw: unknown) {
    const { list } = await this.pages(validate(pairing, raw).code)
    return success(list.map(({ platform, name, target }) => ({ platform, name, target })))
  }
  @Post('link')
  @WorkspacePermission('admin')
  async link(@Body() raw: unknown) {
    const q = validate(
      pairing.extend({ brandId: z.uuid(), target: z.string().regex(/^\d{1,40}$/), platform }),
      raw,
    )
    const { flow, list } = await this.pages(q.code)
    const page = list.find((p) => p.target === q.target && p.platform === q.platform)
    const key = { workspaceId: getWorkspaceId(), brandId: q.brandId, platform: q.platform }
    if (
      !page ||
      !(await this.db.brand.findFirst({
        where: {
          workspaceId: key.workspaceId,
          id: key.brandId,
          archivedAt: null,
          client: { archivedAt: null },
        },
      }))
    )
      throw unavailable()
    const data = {
      name: page.name,
      target: q.target,
      expiresAt: new Date(page.expiresAt),
      credential: seal(page.token, tokenScope({ ...key, target: q.target })),
    }
    return this.db.$transaction(
      async (tx) => {
        const consumed = await tx.metaFlow.deleteMany({
          where: { id: flow.id, expiresAt: { gt: new Date() } },
        })
        if (!consumed.count) throw unavailable()
        const current = await tx.metaAccount.findFirst({ where: key })
        if (current?.credential && current.target !== page.target)
          throw new ConflictException('Disconnect the existing destination first.')
        const other = await tx.metaAccount.findFirst({
          where: {
            workspaceId: key.workspaceId,
            platform: key.platform,
            target: q.target,
            brandId: { not: q.brandId },
          },
        })
        if (other) throw new ConflictException('This destination is mapped to another brand.')
        if (current) await tx.metaAccount.update({ where: { id: current.id }, data })
        else await tx.metaAccount.create({ data: { ...key, ...data } })
        return success(true)
      },
      { isolationLevel: 'Serializable' },
    )
  }
  @Post('list')
  @WorkspacePermission('admin')
  async list(@Body() raw: unknown) {
    const { page } = validate(z.strictObject({ page: z.int().min(0).max(100000) }), raw)
    const workspaceId = getWorkspaceId()
    const accounts = await this.db.metaAccount.findMany({
      where: { workspaceId, credential: { not: null } },
      select: accountFields,
      orderBy: { name: 'asc' },
    })
    const jobs = await this.db.metaDelivery.findMany({
      where: { workspaceId },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      skip: page * 20,
      take: 21,
    })
    return success({
      ready: ready(),
      enabled: enabled(),
      accounts,
      jobs: jobs.slice(0, 20),
      more: jobs.length > 20,
    })
  }
  @Post('disconnect')
  @WorkspacePermission('admin')
  async disconnect(@Body() raw: unknown) {
    const { id } = validate(identity, raw)
    const workspaceId = getWorkspaceId()
    return this.db.$transaction(
      async (tx) => {
        const a = await tx.metaAccount.findFirst({ where: { workspaceId, id } })
        if (!a) throw unavailable()
        const where = { workspaceId, brandId: a.brandId, platform: a.platform, target: a.target }
        if (await tx.metaDelivery.count({ where: { ...where, status: { in: ['pending', 'sending'] } } }))
          throw new ConflictException('Cancel pending deliveries or wait for sending to finish.')
        await tx.metaAccount.delete({ where: { id } })
        return success(true)
      },
      { isolationLevel: 'Serializable' },
    )
  }
  @Post('enqueue')
  @WorkspacePermission('admin')
  async enqueue(@Body() raw: unknown) {
    if (!enabled()) throw new BadRequestException('Publishing is disabled on the API.')
    const q = validate(
      z.strictObject({
        postId: z.uuid(),
        postRevision: z.int().positive(),
        accountId: z.uuid(),
        slot: identity.extend({ revision: z.int().positive() }).nullable(),
        confirm: z.literal(true),
      }),
      raw,
    )
    const workspaceId = getWorkspaceId()
    try {
      return await this.db.$transaction(
        async (tx) => {
          const a = await tx.metaAccount.findFirst({ where: { workspaceId, id: q.accountId } })
          if (!a) throw unavailable()
          const slot = q.slot
            ? await tx.publicationSlot.findFirst({
                where: {
                  ...q.slot,
                  workspaceId,
                  postId: q.postId,
                  brandId: a.brandId,
                  platform: a.platform,
                },
              })
            : null
          if (q.slot && (!slot || slot.startsAt.getTime() <= Date.now()))
            throw new ConflictException('Choose a current future slot.')
          const route = {
            workspaceId,
            postId: q.postId,
            postRevision: q.postRevision,
            brandId: a.brandId,
            platform: a.platform,
            target: a.target,
            slotId: slot?.id ?? null,
            due: slot?.startsAt ?? new Date(),
          }
          const { text } = await checkDelivery(tx, route)
          const dedup = slot
            ? 'slot:' + slot.id
            : 'now:' + workspaceId + ':' + q.postId + ':' + a.platform
          if (slot) {
            const changed = await tx.publicationSlot.updateMany({
              where: { id: slot.id, revision: slot.revision, delivery: null },
              data: { revision: { increment: 1 } },
            })
            if (!changed.count) throw unavailable()
          }
          const job = await tx.metaDelivery.create({
            data: { ...route, authorId: getUserId(), dedup, name: a.name, caption: text.slice(0, 150) },
          })
          return success({ id: job.id })
        },
        { isolationLevel: 'Serializable' },
      )
    } catch (e) {
      if (e && typeof e === 'object' && 'code' in e && ['P2002', 'P2034'].includes(String(e.code)))
        throw new ConflictException('Already queued or changed. Check publishing history.')
      throw e
    }
  }
  @Post('action')
  @WorkspacePermission('admin')
  async action(@Body() raw: unknown) {
    const { id, retry, attempts } = validate(
      identity.extend({ retry: z.boolean(), attempts: z.int().nonnegative() }),
      raw,
    )
    if (retry && !enabled()) throw new BadRequestException('Publishing disabled.')
    const where = {
      workspaceId: getWorkspaceId(),
      id,
      attempts,
      status: { in: retry ? ['failed'] : ['pending', 'failed'] },
    }
    const result = await this.db.metaDelivery.updateMany({
      where,
      data: retry
        ? { status: 'pending', authorId: getUserId(), message: 'Retry requested' }
        : { status: 'cancelled', dedup: null, slotId: null, message: 'Cancelled' },
    })
    if (!result.count) throw unavailable()
    return success(true)
  }
}
