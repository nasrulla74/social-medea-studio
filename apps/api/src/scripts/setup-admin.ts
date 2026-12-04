import 'dotenv/config'

import { PrismaClient } from '@social-medea/database'
import { hashPassword } from '../auth/auth.crypto'
import { z } from 'zod'

const database = new PrismaClient()

async function main() {
  const email = z.string()
    .trim()
    .toLowerCase()
    .email()
    .max(254)
    .parse(process.env.SETUP_ADMIN_EMAIL)

  const password = z.string()
    .min(12)
    .max(256)
    .parse(process.env.SETUP_ADMIN_PASSWORD)

  const userId = 'user-demo-001'
  const workspaceId = 'workspace-demo-001'

  const passwordHash = await hashPassword(password)

  await database.$transaction(async tx => {
    const membership =
      await tx.workspaceMembership.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId,
            userId,
          },
        },
        include: {
          user: true,
          workspace: true,
        },
      })

    if (
      !membership ||
      membership.role !== 'owner' ||
      !membership.isActive ||
      !membership.user.isActive ||
      !membership.workspace.isActive
    ) {
      throw new Error(
        'Active workspace owner could not be found.'
      )
    }

    await tx.user.update({
      where: { id: userId },
      data: {
        email,
        passwordHash,
      },
    })

    await tx.authSession.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    })
  })

  console.log('Administrator credentials configured.')
}

main()
  .catch(() => {
    console.error(
      'Administrator setup failed. Check email, password and workspace.'
    )

    process.exitCode = 1
  })
  .finally(() => database.$disconnect())
