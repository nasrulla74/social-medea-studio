import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/layout/PageHeader'
import { PageContainer } from '@/components/layout/PageContainer'
import type { NavigationId } from '@/config/navigation'
import { useAuth } from '@/features/auth/context/auth-context'
import { request } from '@/features/ai/request'
import { AccountPanel } from '@/features/auth/components/AccountPanel'

type Navigate = (page: NavigationId) => void
type Client = { id:string; name:string; code:string }
type Review = { id:string; brand:{name:string}; day:string|null; caption:string; platform:string }
type Notice = { id:string; summary:string; createdAt:string; readAt:string|null }
type Inbox = { unread:number; clients:Client[]; reviews:Review[]; events:Notice[] }
type Directory = {
  people:{role:string;user:{id:string;name:string;email:string}}[]
  clients:(Client & { accountManagerId:string|null; updatedAt:string })[]
  reviews:(Review & { reviewerId:string|null; revision:number })[]
}
type History = { more:boolean; items:{id:string;actor:string;recipient:string|null;summary:string;createdAt:string;subjectId:string}[] }
const field = 'min-w-0 rounded-md border bg-background px-2 py-1.5 text-xs'
const row = 'flex flex-wrap items-center gap-2 border-t px-3 py-2'
const reviewLabel = (p:Review) => [p.brand.name,p.platform,p.day,p.caption.slice(0,90)].join(' · ')
const clientLabel = (c:Client) => c.code + ' · ' + c.name

export function TeamPage({navigate}:{navigate:Navigate}) {
  const a = useAuth()
  return a ? <Team key={a.workspace.id+a.user.id+a.workspace.role} workspace={a.workspace.id}
    user={a.user.id} role={a.workspace.role} navigate={navigate}/> : null
}

function Team({workspace,user,role,navigate}:{workspace:string;user:string;role:string;navigate:Navigate}) {
  const admin = role === 'admin' || role === 'owner'
  const cache = useQueryClient()
  const [tab,view] = useState('Inbox')
  const [search,find] = useState('')
  const [page,turn] = useState(0)
  const [busy,lock] = useState(false)
  const [error,warn] = useState('')
  const [notice,say] = useState('')
  const key = ['team',workspace,user]
  const api = <T,>(op:string,body:unknown={}) => request<T>(workspace,'POST','/team/'+op,body)
  const inbox = useQuery({
    queryKey:[...key,'inbox'], queryFn:()=>api<Inbox>('inbox'), enabled:tab==='Inbox',
    refetchInterval:60000, retry:false, gcTime:0,
  })
  const directory = useQuery({
    queryKey:[...key,role,'directory'], queryFn:()=>api<Directory>('directory'),
    enabled:admin && tab==='Assignments', retry:false, gcTime:0,
  })
  const history = useQuery({
    queryKey:[...key,role,'history',page], queryFn:()=>api<History>('history',{page}),
    enabled:admin && tab==='History', retry:false, gcTime:0,
  })
  const refresh = () => cache.invalidateQueries({queryKey:key})
  async function save(op:'read'|'assign',body:unknown) {
    if (busy) return
    lock(true)
    warn('')
    say('')
    try {
      await api(op,body)
      if (op==='assign') {
        say('Assignment updated.')
        await cache.invalidateQueries({queryKey:['content',workspace]})
      }
    } catch(e) {
      warn(e instanceof Error ? e.message : 'Update failed.')
    } finally {
      await refresh()
      lock(false)
    }
  }
  const data = inbox.data
  const dir = directory.data
  const items = dir ? [
    ...dir.reviews.map(p=>({label:reviewLabel(p),kind:'review',id:p.id,previous:p.reviewerId,version:{revision:p.revision}})),
    ...dir.clients.map(c=>({label:clientLabel(c),kind:'client',id:c.id,previous:c.accountManagerId,version:{updatedAt:c.updatedAt}})),
  ].filter(item=>item.label.toLowerCase().includes(search.trim().toLowerCase())) : []
  const current = tab==='Inbox'?inbox:tab==='Assignments'?directory:tab==='History'?history:null
  return <PageContainer>
    <PageHeader title="Team" description={'Your workspace role · '+role}
      actions={<Button variant="outline" title="Refresh team" disabled={busy} onClick={()=>void refresh()}><RefreshCw/></Button>}/>
    <div className="flex flex-wrap gap-2">
      {['Inbox',...(admin?['Assignments','History']:[]),'Access & security'].map(t=>
        <Button key={t} disabled={busy} variant={tab===t?'default':'outline'}
          onClick={()=>{view(t);warn('');say('')}}>{t}</Button>)}
    </div>
    {(error||current?.error)&&<p role="alert" className="text-destructive">{error||current?.error?.message}</p>}
    {notice&&<p role="status">{notice}</p>}
    {current?.isLoading&&<p>Loading team…</p>}
    {tab==='Inbox'&&data&&<div className="grid items-start gap-3 text-xs lg:grid-cols-[2fr_1fr]">
      <section className="rounded-md border">
        <div className="flex items-center justify-between p-3">
          <strong>Notifications · {data.unread} unread</strong>
          <Button variant="outline" size="sm" disabled={busy||!data.unread||!data.events.length}
            onClick={()=>void save('read',{through:data.events[0].createdAt})}>Mark all read</Button>
        </div>
        {!data.events.length&&<p className="p-3 text-muted-foreground">No notifications yet.</p>}
        {data.events.map(e=><div key={e.id} className={row}>
          <div className="min-w-0 flex-1 break-words">
            <p className={e.readAt?'text-muted-foreground':'font-semibold'}>{e.summary}</p>
            <time className="text-muted-foreground">{new Date(e.createdAt).toLocaleString()}</time>
          </div>
          {!e.readAt&&<Button variant="ghost" size="sm" disabled={busy}
            onClick={()=>void save('read',{id:e.id,through:e.createdAt})}>Mark read</Button>}
        </div>)}
      </section>
      <section className="rounded-md border">
        <Button variant="ghost" onClick={()=>navigate('content-studio')}>My approvals · {data.reviews.length}</Button>
        {data.reviews.map(p=><p className={row} key={p.id}>{reviewLabel(p)}</p>)}
        <Button variant="ghost" onClick={()=>navigate('clients')}>My clients · {data.clients.length}</Button>
        {data.clients.map(c=><p className={row} key={c.id}>{clientLabel(c)}</p>)}
      </section>
    </div>}
    {tab==='Assignments'&&dir&&<section className="rounded-md border text-xs">
      <div className="flex flex-wrap items-center gap-3 p-3">
        <input className={field} value={search} placeholder="Search clients and reviews" onChange={e=>find(e.target.value)}/>
        <span>Assignments change responsibility only. Reviews require an owner or admin.</span>
      </div>
      {!items.length&&<p className="p-3">No matching clients or pending posts.</p>}
      {items.map(i=><form key={i.kind+i.id+String(i.previous)} className={row} onSubmit={e=>{
        e.preventDefault()
        const userId = String(new FormData(e.currentTarget).get('person')||'')||null
        if(userId!==i.previous) void save('assign',{kind:i.kind,id:i.id,previous:i.previous,userId,...i.version})
      }}>
        <span className="w-14 capitalize text-muted-foreground">{i.kind}</span>
        <span className="min-w-40 flex-1 break-words">{i.label}</span>
        <select name="person" aria-label={'Assign '+i.label} defaultValue={i.previous??''} disabled={busy} className={field+' max-w-64'}>
          <option value="">Unassigned</option>
          {dir.people.filter(p=>i.kind==='client'||['owner','admin'].includes(p.role)).map(p=>
            <option key={p.user.id} value={p.user.id}>{p.user.name} · {p.user.email} · {p.role}</option>)}
        </select>
        <Button type="submit" size="sm" variant="outline"
          disabled={busy || (i.kind==='review' && !!i.previous && i.previous!==user && role!=='owner')}>
          Save
        </Button>
      </form>)}
    </section>}
    {tab==='History'&&history.data&&<section className="rounded-md border text-xs">
      <p className="p-3 font-semibold">Team activity · page {page+1}</p>
      {!history.data.items.length&&<p className="p-3">No events on this page.</p>}
      {history.data.items.map(e=><div key={e.id} className={row}>
        <time>{new Date(e.createdAt).toLocaleString()}</time><strong>{e.actor}</strong>
        <span title={e.subjectId}>{e.summary}</span>
        {e.recipient&&<span className="text-muted-foreground">To {e.recipient}</span>}
      </div>)}
      <div className={row}>
        <Button variant="outline" disabled={!page} onClick={()=>turn(page-1)}>Previous</Button>
        <Button variant="outline" disabled={!history.data.more} onClick={()=>turn(page+1)}>Next</Button>
      </div>
    </section>}
    {tab==='Access & security'&&<>
      <p className="text-xs text-muted-foreground">Owners manage membership. Owners and admins manage approvals, billing and servers. Managers can edit content. Members and viewers have read access.</p>
      <AccountPanel/>
    </>}
  </PageContainer>
}
