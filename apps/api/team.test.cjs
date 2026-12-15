const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { TeamController, assignment } = require('./dist/team.controller')
const { workspaceStorage } = require('./dist/common/context/workspace-context')
const { WORKSPACE_PERMISSION_KEY } = require('./dist/common/context/workspace-permissions')

const context = { workspaceId: randomUUID(), userId: randomUUID(), role: 'admin' }
const review = { kind:'review', id:randomUUID(), revision:2, previous:null, userId:randomUUID() }

test('team permissions and request allowlist', () => {
  for (const method of ['assign','directory','history'])
    assert.equal(Reflect.getMetadata(WORKSPACE_PERMISSION_KEY,TeamController.prototype[method]),'admin')
  for (const method of ['inbox','count','read'])
    assert.equal(Reflect.getMetadata(WORKSPACE_PERMISSION_KEY,TeamController.prototype[method]),'read')
  assert.ok(assignment.safeParse(review).success)
  for (const extra of [{workspaceId:randomUUID()},{revision:0},{userId:'x'},{role:'owner'}])
    assert.equal(assignment.safeParse({...review,...extra}).success,false)
})

test('notification read is scoped to workspace and recipient', async () => {
  let seen
  const api = new TeamController({teamEvent:{updateMany:async q=>{seen=q.where}}})
  const id=randomUUID()
  await workspaceStorage.run(context,()=>api.read({id,through:new Date().toISOString()}))
  assert.equal(seen.workspaceId,context.workspaceId)
  assert.equal(seen.recipientId,context.userId)
  assert.equal(seen.id,id)
  assert.equal(seen.readAt,null)
})

test('review assignment rejects missing or ineligible members and stale versions',async()=>{
  for(const person of [null,{role:'manager'},{role:'admin',user:{name:'A'}}]){
    let touched=false
    const tx={
      workspaceMembership:{findFirst:async q=>{
        assert.equal(q.where.workspaceId,context.workspaceId)
        assert.equal(q.where.isActive,true)
        assert.equal(q.where.userId,review.userId)
        return person
      }},
      contentPost:{updateManyAndReturn:async q=>{
        touched=true
        assert.deepEqual(q.where,{workspaceId:context.workspaceId,id:review.id,status:'review',revision:2,reviewerId:null})
        return []
      }}
    }
    const api=new TeamController({$transaction:fn=>fn(tx)})
    await assert.rejects(workspaceStorage.run(context,()=>api.assign(review)),/eligible|changed/)
    assert.equal(touched,person?.role==='admin')
  }
})

test('another admin cannot take an assigned review',async()=>{
  const api=new TeamController({})
  await assert.rejects(workspaceStorage.run(context,()=>api.assign({...review,previous:randomUUID()})),/assigned reviewer/)
})
