import { Inject, Injectable, BadRequestException } from '@nestjs/common'
import { postLimits, postText } from '@social-medea/shared-types'
import type { MediaAsset, Prisma, MetaDelivery } from '@social-medea/database'
import { DatabaseService } from '../database/database.service'
import { unseal } from '../ai/credentials'
import { sign, objectKey } from '../media/r2'
import { DeliveryError, enabled, publish } from './graph'

type Route = Pick<
  MetaDelivery,
  'workspaceId' | 'brandId' | 'platform' | 'target' | 'postId' | 'postRevision' | 'slotId' | 'due'
>
export function tokenScope(a: Pick<Route, 'workspaceId' | 'brandId' | 'platform' | 'target'>) {
  return ['meta', a.workspaceId, a.brandId, a.platform, a.target].join(':')
}
export function validateMedia(
  platform: string,
  asset: Pick<MediaAsset, 'mime' | 'size' | 'archived' | 'ready'> | null,
) {
  if (asset && (asset.archived || !asset.ready)) throw new BadRequestException('Media unavailable.')
  if (platform === 'Instagram' && (asset?.mime !== 'image/jpeg' || asset.size > 8 * 1024 * 1024))
    throw new BadRequestException('Instagram requires one JPEG up to 8 MiB. Convert in Media Library.')
  if (platform === 'Facebook' && asset && !['image/png', 'image/jpeg'].includes(asset.mime))
    throw new BadRequestException('Facebook supports text, JPEG or PNG here.')
}
export async function checkDelivery(db: Prisma.TransactionClient, d: Route) {
  const { workspaceId, brandId, platform, target } = d
  const account = await db.metaAccount.findFirst({ where: { workspaceId, brandId, platform, target } })
  if (!account?.credential || account.expiresAt.getTime() <= Math.max(Date.now(), d.due.getTime()))
    throw new BadRequestException('Reconnect this account before publishing. Check its expiry.')
  const post = await db.contentPost.findFirst({
    where: {
      id: d.postId,
      revision: d.postRevision,
      workspaceId,
      brandId,
      status: 'approved',
      brand: { archivedAt: null, client: { archivedAt: null } },
    },
    include: { asset: true },
  })
  if (!post) throw new BadRequestException('An approved, current post and active brand are required.')
  if (d.slotId) {
    const slot = await db.publicationSlot.findFirst({
      where: { id: d.slotId, workspaceId, brandId, platform, postId: post.id, startsAt: d.due },
    })
    if (!slot) throw new BadRequestException('Calendar slot changed. Refresh the calendar.')
  } else if (post.platform !== platform) throw new BadRequestException('Select the approved platform.')
  const text = postText(post)
  if (
    !['Facebook', 'Instagram'].includes(platform) ||
    Array.from(text).length > postLimits[platform as 'Facebook' | 'Instagram']
  )
    throw new BadRequestException('Check target platform and caption length.')
  validateMedia(platform, post.asset)
  if (post.asset && (post.asset.workspaceId !== workspaceId || post.asset.brandId !== brandId))
    throw new BadRequestException('Media does not match this brand.')
  return { text, asset: post.asset, token: unseal(account.credential, tokenScope(account)) }
}

@Injectable()
export class MetaWorker {
  private timer?: ReturnType<typeof setInterval>
  private busy = false
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.tick().catch(() => console.warn('Meta queue check failed.'))
    }, 10000)
    this.timer.unref()
  }
  onModuleDestroy() {
    clearInterval(this.timer)
  }
  async tick() {
    if (this.busy) return
    this.busy = true
    try {
      await this.db.metaFlow.deleteMany({ where: { expiresAt: { lt: new Date() } } })
      if (!enabled()) return
      await this.db.metaDelivery.updateMany({
        where: { status: 'sending', updatedAt: { lt: new Date(Date.now() - 600000) } },
        data: {
          status: 'unknown',
          message: 'Interrupted. Verify on Meta before taking further action.',
        },
      })
      const rows = await this.db.metaDelivery.findMany({
        where: { status: 'pending', due: { lte: new Date() } },
        orderBy: { due: 'asc' },
        take: 5,
      })
      await Promise.all(rows.map((row) => this.run(row)))
    } finally {
      this.busy = false
    }
  }
  async run(row: MetaDelivery) {
    if (!enabled()) return
    const where = { id: row.id, workspaceId: row.workspaceId }
    const claim = await this.db.metaDelivery.updateMany({
      where: { ...where, status: 'pending', due: { lte: new Date() }, attempts: row.attempts },
      data: { status: 'sending', attempts: { increment: 1 } },
    })
    if (!claim.count) return
    let sent = false
    try {
      if (!row.attempts && Date.now() - row.due.getTime() > 900000)
        throw new DeliveryError('Missed delivery window. Review before retrying.')
      const member = await this.db.workspaceMembership.findFirst({
        where: {
          workspaceId: row.workspaceId,
          userId: row.authorId,
          isActive: true,
          user: { isActive: true },
          workspace: { isActive: true },
          role: { in: ['admin', 'owner'] },
        },
      })
      if (!member) throw new DeliveryError('Publishing administrator no longer active.')
      const { text, asset, token } = await checkDelivery(this.db, row)
      let image: string | undefined
      if (asset) {
        const store = await this.db.mediaStorage.findUnique({ where: { workspaceId: row.workspaceId } })
        if (!store) throw new DeliveryError('Media storage is unavailable.')
        image = sign(store, 'GET', objectKey(asset)).url
      }
      const remoteId = await publish(row.platform, row.target, token, text, image)
      sent = true
      await this.db.metaDelivery.update({
        where,
        data: { remoteId, status: 'published', message: 'Published' },
      })
    } catch (e) {
      const unknown = sent || (e instanceof DeliveryError && e.uncertain)
      const message = sent
        ? 'Verify delivery on Meta.'
        : e instanceof DeliveryError || e instanceof BadRequestException
          ? e.message
          : 'Check account and storage configuration.'
      await this.db.metaDelivery.updateMany({
        where: { ...where, status: 'sending' },
        data: { status: unknown ? 'unknown' : 'failed', message },
      })
    }
  }
}
