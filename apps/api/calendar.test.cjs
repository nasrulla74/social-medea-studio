const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { CalendarController, expand, schedule, instant } = require('./dist/content/calendar.controller')
const { workspaceStorage } = require('./dist/common/context/workspace-context')
const { queueState } = require('@social-medea/shared-types')
const q = {
  id: randomUUID(),
  revision: 1,
  day: '2040-01-31',
  time: '09:00',
  zone: 'America/New_York',
  platforms: ['Instagram', 'Facebook'],
  lead: 24,
  repeat: 'monthly',
  count: 3,
}
test('monthly recurrence clamps leap day and restores original date and wall clock after DST', () => {
  const dates = expand(q)
  assert.deepEqual(
    dates.map((d) => d.startsAt.toISOString()),
    ['2040-01-31T14:00:00.000Z', '2040-02-29T14:00:00.000Z', '2040-03-31T13:00:00.000Z'],
  )
  assert.equal(dates[2].deadline.toISOString(), '2040-03-30T13:00:00.000Z')
})
test('rejects DST gaps and folds, handles fractional offsets and midnight', () => {
  assert.throws(() => instant('2026-03-08', '02:30', q.zone), /ambiguous/)
  assert.throws(() => instant('2026-11-01', '01:30', q.zone), /ambiguous/)
  assert.equal(
    instant('2030-01-01', '00:00', 'Asia/Kathmandu').toISOString(),
    '2029-12-31T18:15:00.000Z',
  )
})
test('schedule validates scope, recurrence bounds, targets and time', () => {
  assert.ok(schedule.safeParse(q).success)
  for (const patch of [
    { day: '2040-02-30' },
    { workspaceId: randomUUID() },
    { platforms: ['X', 'X'] },
    { platforms: ['unknown'] },
    { zone: 'invalid' },
    { time: '24:00' },
    { count: 53 },
    { lead: -1 },
  ])
    assert.equal(schedule.safeParse({ ...q, ...patch }).success, false)
  assert.throws(() => expand({ ...q, day: '2001-01-01' }), /future/)
})
test('publication readiness requires approval and active assets', () => {
  const e = { status: 'draft', startsAt: '2040-01-02T12:00Z', deadline: '2040-01-01T12:00Z' }
  const now = Date.parse(e.deadline)
  assert.equal(queueState(e, now - 1), 'Awaiting approval')
  assert.equal(queueState(e, now), 'Overdue')
  assert.equal(queueState({ ...e, status: 'approved' }, now), 'Queued')
  assert.equal(queueState({ ...e, status: 'approved' }, Date.parse(e.startsAt)), 'Due')
  assert.equal(queueState({ ...e, status: 'approved', blocked: 'Archived media' }, now), 'Blocked')
})
test('moves and cancellations check authenticated workspace and expected revision', async () => {
  const workspaceId = randomUUID(),
    version = { id: q.id, revision: 1 }
  const check = async ({ where }) => {
    assert.deepEqual(where, { ...version, workspaceId, delivery:null })
    return { count: 0 }
  }
  const controller = new CalendarController({
    publicationSlot: { updateMany: check, deleteMany: check },
  })
  await workspaceStorage.run({ workspaceId, userId: randomUUID(), role: 'admin' }, async () => {
    await assert.rejects(
      controller.move({ ...version, day: q.day, time: q.time, zone: q.zone, lead: 0 }),
      /changed/,
    )
    await assert.rejects(controller.cancel(version), /changed/)
  })
})
