import 'dotenv/config'

import { PrismaClient } from '@social-medea/database'
import { hashPassword } from '../auth/auth.crypto'
import { z } from 'zod'

const database = new PrismaClient()

const configurationSchema = z.object({
  workspaceName: z.string().trim().min(2).max(150),

  workspaceSlug: z.string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),

  adminName: z.string().trim().min(2).max(150),

  adminEmail: z.string()
    .trim()
    .toLowerCase()
    .email()
    .max(254),

  adminPassword: z.string().min(12).max(256),

  currencyCode: z.string()
    .regex(/^[A-Z]{3}$/),

  timezone: z.string().refine(value => {
    try {
      new Intl.DateTimeFormat('en', {
        timeZone: value,
      })

      return true
    } catch {
      return false
    }
  }),

  languageCode: z.string()
    .regex(/^[a-z]{2,3}$/),
})

async function main() {
  const config = configurationSchema.parse({
    workspaceName: process.env.BOOTSTRAP_WORKSPACE_NAME,
    workspaceSlug: process.env.BOOTSTRAP_WORKSPACE_SLUG,
    adminName: process.env.BOOTSTRAP_ADMIN_NAME,
    adminEmail: process.env.BOOTSTRAP_ADMIN_EMAIL,
    adminPassword: process.env.BOOTSTRAP_ADMIN_PASSWORD,
    currencyCode: process.env.BOOTSTRAP_CURRENCY ?? 'MVR',
    timezone: process.env.BOOTSTRAP_TIMEZONE ?? 'Indian/Maldives',
    languageCode: process.env.BOOTSTRAP_LANGUAGE ?? 'en',
  })

  const passwordHash = await hashPassword(
    config.adminPassword
  )

  const result = await database.$transaction(async tx => {
    await tx.$executeRaw`
      LOCK TABLE workspaces, users, workspace_memberships
      IN SHARE ROW EXCLUSIVE MODE
    `

    const workspaceCount = await tx.workspace.count()
    const userCount = await tx.user.count()

    if (workspaceCount !== 0 || userCount !== 0) {
      throw new Error('INSTALLATION_ALREADY_INITIALIZED')
    }

    const workspace = await tx.workspace.create({
      data: {
        name: config.workspaceName,
        slug: config.workspaceSlug,
        currencyCode: config.currencyCode,
        timezone: config.timezone,
        languageCode: config.languageCode,
      },
    })

    const user = await tx.user.create({
      data: {
        name: config.adminName,
        email: config.adminEmail,
        passwordHash,
      },
    })

    await tx.workspaceMembership.create({
      data: {
        workspaceId: workspace.id,
        userId: user.id,
        role: 'owner',
      },
    })

    await tx.workspaceCounter.createMany({
      data: [
        'client',
        'brand',
        'service',
        'package',
      ].map(key => ({
        workspaceId: workspace.id,
        key,
        value: 0,
      })),
    })

    return {
      workspaceId: workspace.id,
      workspaceName: workspace.name,
      ownerId: user.id,
    }
  })

  console.log('Production workspace initialized.')
  console.log('Workspace:', result.workspaceName)
  console.log('Workspace ID:', result.workspaceId)
  console.log('Owner ID:', result.ownerId)
}

main()
  .catch(error => {
    if (error instanceof z.ZodError) {
      console.error(
        'Invalid configuration:',
        error.issues.map(
          issue => issue.path.join('.')
        ).join(', ')
      )
    } else if (
      error instanceof Error &&
      error.message === 'INSTALLATION_ALREADY_INITIALIZED'
    ) {
      console.error(
        'Initialization refused: existing users or workspaces found.'
      )
    } else {
      console.error(
        'Production initialization failed.'
      )
    }

    process.exitCode = 1
  })
  .finally(() => database.$disconnect())
