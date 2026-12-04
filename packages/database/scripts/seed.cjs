const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

const workspaceId = 'workspace-demo-001'

const users = [
  {
    id: 'user-demo-001',
    name: 'Agency Admin',
    email: 'admin@example.invalid',
    role: 'owner',
  },
  {
    id: 'user-demo-002',
    name: 'Account Manager A',
    email: 'manager-a@example.invalid',
    role: 'manager',
  },
  {
    id: 'user-demo-003',
    name: 'Account Manager B',
    email: 'manager-b@example.invalid',
    role: 'manager',
  },
]

async function seed() {
  await prisma.$transaction(async tx => {
    await tx.workspace.upsert({
      where: { id: workspaceId },
      update: {},
      create: {
        id: workspaceId,
        name: 'Social Medea Studio',
        slug: 'social-medea-studio',
        currencyCode: 'MVR',
        timezone: 'Indian/Maldives',
        languageCode: 'en',
      },
    })

    for (const user of users) {
      await tx.user.upsert({
        where: { id: user.id },
        update: {},
        create: {
          id: user.id,
          name: user.name,
          email: user.email,
        },
      })

      await tx.workspaceMembership.upsert({
        where: {
          workspaceId_userId: {
            workspaceId,
            userId: user.id,
          },
        },
        update: {},
        create: {
          workspaceId,
          userId: user.id,
          role: user.role,
        },
      })
    }

    for (const key of [
      'client',
      'brand',
      'service',
      'package',
    ]) {
      await tx.workspaceCounter.upsert({
        where: {
          workspaceId_key: {
            workspaceId,
            key,
          },
        },
        update: {},
        create: {
          workspaceId,
          key,
          value: 0,
        },
      })
    }
  })

  console.log('Development workspace initialized.')
  console.log('Workspace:', workspaceId)
  console.log('Development users:', users.length)
}

seed()
  .catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
