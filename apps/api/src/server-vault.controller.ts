import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Inject,
  Post,
} from '@nestjs/common'
import { z } from 'zod'
import { DatabaseService } from './database/database.service'
import { WorkspaceAccess } from './common/context/workspace-access.decorator'
import { WorkspacePermission } from './common/context/workspace-permissions'
import { getWorkspaceId, getUserId } from './common/context/workspace-context'
import { success } from './common/api-response'

const payload = z.strictObject({
  revision: z.int().nonnegative(),
  ciphertext: z
    .string()
    .max(90000)
    .regex(/^sms1\.[A-Za-z0-9_-]{64,}$/),
})

@Controller('server-vault')
@WorkspaceAccess()
export class ServerVaultController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @WorkspacePermission('admin')
  async get() {
    const key = { workspaceId: getWorkspaceId(), userId: getUserId() }
    return success(
      await this.db.serverVault.findUnique({
        where: { workspaceId_userId: key },
        select: { ciphertext: true, revision: true },
      }),
    )
  }

  @Post()
  @WorkspacePermission('admin')
  async save(@Body() body: unknown) {
    const parsed = payload.safeParse(body)
    if (!parsed.success) throw new BadRequestException('Invalid encrypted server list.')
    const { revision, ciphertext } = parsed.data
    const key = { workspaceId: getWorkspaceId(), userId: getUserId() }
    const result =
      revision === 0
        ? await this.db.serverVault.createMany({ data: [{ ...key, ciphertext }], skipDuplicates: true })
        : await this.db.serverVault.updateMany({
            where: { ...key, revision },
            data: { ciphertext, revision: { increment: 1 } },
          })
    if (result.count !== 1) throw new ConflictException('Server list changed on another device.')
    return success({ revision: revision + 1 })
  }
}
