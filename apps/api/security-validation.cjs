require('dotenv/config')

const { PrismaClient } = require('@social-medea/database')
const { hash } = require('@node-rs/argon2')
const { randomUUID, randomBytes } = require('node:crypto')
const assert = require('node:assert/strict')

const db = new PrismaClient()

const baseURL = 'http://127.0.0.1:3001/api/v1'

const runId = randomUUID()
const password = randomBytes(24).toString('hex')

const workspaceIds = []
const userIds = []
const clientIds = []

let passed = 0

async function request(
  method,
  path,
  token,
  workspaceId,
  body
) {
  const headers = {
    Accept: 'application/json',
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  if (workspaceId) {
    headers['X-Workspace-Id'] = workspaceId
  }

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  const response = await fetch(`${baseURL}${path}`, {
    method,
    headers,
    body: body === undefined
      ? undefined
      : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })

  const text = await response.text()

  let data

  try {
    data = JSON.parse(text)
  } catch {
    data = text
  }

  return {
    status: response.status,
    body: data,
  }
}

function check(name, result, expected) {
  assert.equal(
    result.status,
    expected,
    `${name}: expected ${expected}, received ${result.status}`
  )

  passed++

  console.log(`PASS ${passed}: ${name}`)
}

async function createWorkspace(label) {
  const workspace = await db.workspace.create({
    data: {
      name: `Security validation ${label}`,
      slug: `security-${label}-${runId}`,
    },
  })

  workspaceIds.push(workspace.id)

  return workspace
}

async function createUser(role, workspaceId) {
  const user = await db.user.create({
    data: {
      name: `Security validation ${role}`,
      email: `${role}-${runId}@example.invalid`,
      passwordHash: await hash(password),
    },
  })

  userIds.push(user.id)

  await db.workspaceMembership.create({
    data: {
      workspaceId,
      userId: user.id,
      role,
    },
  })

  const login = await request(
    'POST',
    '/auth/login',
    null,
    null,
    {
      email: user.email,
      password,
    }
  )

  check(`${role} login`, login, 200)

  return {
    id: user.id,
    token: login.body.data.accessToken,
  }
}

async function createClient(workspaceId, label) {
  const client = await db.client.create({
    data: {
      workspaceId,
      name: `Security validation ${label}`,
      code: `SEC-${runId}-${label}`,
      status: 'active',
    },
  })

  clientIds.push(client.id)

  return client
}

async function main() {
  check(
    'API health',
    await request('GET', '/health'),
    200
  )

  const a = await createWorkspace('a')
  const b = await createWorkspace('b')

  const owner = await createUser('owner', a.id)
  const manager = await createUser('manager', a.id)
  const viewer = await createUser('viewer', a.id)

  const clientA = await createClient(a.id, 'a')
  const clientB = await createClient(b.id, 'b')

  check(
    'Unauthenticated request rejected',
    await request('GET', '/clients'),
    401
  )

  check(
    'Invalid token rejected',
    await request('GET', '/clients', 'invalid', a.id),
    401
  )

  check(
    'Missing workspace rejected',
    await request('GET', '/clients', owner.token),
    400
  )

  check(
    'Unauthorized workspace rejected',
    await request('GET', '/clients', owner.token, b.id),
    403
  )

  check(
    'Owner can read own client',
    await request(
      'GET',
      `/clients/${clientA.id}`,
      owner.token,
      a.id
    ),
    200
  )

  check(
    'Cross-workspace client access rejected',
    await request(
      'GET',
      `/clients/${clientB.id}`,
      owner.token,
      a.id
    ),
    404
  )

  check(
    'Viewer can read records',
    await request(
      'GET',
      '/clients',
      viewer.token,
      a.id
    ),
    200
  )

  check(
    'Viewer cannot create records',
    await request(
      'POST',
      '/clients',
      viewer.token,
      a.id,
      { name: 'Forbidden test' }
    ),
    403
  )

  check(
    'Viewer cannot update records',
    await request(
      'PATCH',
      `/clients/${clientA.id}`,
      viewer.token,
      a.id,
      { name: 'Forbidden update' }
    ),
    403
  )

  check(
    'Manager can update records',
    await request(
      'PATCH',
      `/clients/${clientA.id}`,
      manager.token,
      a.id,
      { name: 'Security validation updated' }
    ),
    200
  )

  const updated = await db.client.findUniqueOrThrow({
    where: { id: clientA.id },
  })

  assert.equal(updated.updatedBy, manager.id)

  console.log(`PASS ${++passed}: Audit user verified`)

  check(
    'Manager cannot archive records',
    await request(
      'PATCH',
      `/clients/${clientA.id}/archive`,
      manager.token,
      a.id,
      {}
    ),
    403
  )

  check(
    'Uppercase archive bypass rejected',
    await request(
      'PATCH',
      `/CLIENTS/${clientA.id}/ARCHIVE`,
      manager.token,
      a.id,
      {}
    ),
    403
  )

  check(
    'Manager cannot modify service catalogue',
    await request(
      'POST',
      '/services',
      manager.token,
      a.id,
      {}
    ),
    403
  )

  check(
    'Uppercase catalogue bypass rejected',
    await request(
      'POST',
      '/SERVICES',
      manager.token,
      a.id,
      {}
    ),
    403
  )

  check(
    'Manager cannot modify service packages',
    await request(
      'POST',
      '/service-packages',
      manager.token,
      a.id,
      {}
    ),
    403
  )

  check(
    'Owner logout',
    await request(
      'POST',
      '/auth/logout',
      owner.token
    ),
    200
  )

  check(
    'Revoked access token rejected',
    await request(
      'GET',
      '/clients',
      owner.token,
      a.id
    ),
    401
  )

  console.log('\nAll authorization checks passed.')
  console.log('Total passed:', passed)
}

async function cleanup() {
  await db.$transaction([
    db.client.deleteMany({
      where: {
        workspaceId: { in: workspaceIds },
      },
    }),

    db.workspaceCounter.deleteMany({
      where: {
        workspaceId: { in: workspaceIds },
      },
    }),

    db.authSession.deleteMany({
      where: {
        userId: { in: userIds },
      },
    }),

    db.workspaceMembership.deleteMany({
      where: {
        workspaceId: { in: workspaceIds },
      },
    }),

    db.user.deleteMany({
      where: {
        id: { in: userIds },
      },
    }),

    db.workspace.deleteMany({
      where: {
        id: { in: workspaceIds },
      },
    }),
  ])

  console.log('Temporary validation records removed.')
}

main()
  .catch(error => {
    console.error('FAILED:', error.message)
    process.exitCode = 1
  })
  .finally(async () => {
    try {
      await cleanup()
    } catch (error) {
      console.error('Cleanup failed:', error.message)
      process.exitCode = 1
    } finally {
      await db.$disconnect()
    }
  })
