import { useEffect, useState } from 'react'
import {
  Plus, RefreshCw, Pencil, Trash2, Activity, X, KeyRound,
  ShieldCheck, ShieldAlert, ServerCog, Wifi, Container, Boxes, Database,
} from 'lucide-react'
import { ServerVault } from './ServerVault'
import { PostgresPanel } from './PostgresPanel'
import { OdooPanel } from './OdooPanel'
import { DockerPanel } from './DockerPanel'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { useAuth } from '@/features/auth/context/auth-context'
import type { ManagedServer, ServerDraft, ServerMetrics, ServerProbe } from './types'

type Draft = ServerDraft & { keyName: string }
const blank: Draft = {
  name:'',host:'',port:22,username:'root',authType:'key',fingerprint:'',
  password:'',keyToken:'',passphrase:'',keyName:'',
}
const fieldClass = 'w-full rounded-[5px] border border-border bg-background px-2 py-[6px] text-[12px] outline-none focus:ring-1 focus:ring-ring'

function humanBytes(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return `${(value/1073741824).toFixed(1)} GB`
}

export function ServersPage() {
  const auth = useAuth()
  if (!auth) return <p className="text-sm text-muted-foreground">Sign in to manage servers.</p>
  if (!['owner','admin'].includes(auth.workspace.role)) {
    return <p className="text-sm text-muted-foreground">Server administration requires the owner or administrator role.</p>
  }
  return <WorkspaceServers key={`${auth.user.id}:${auth.workspace.id}`} workspaceId={auth.workspace.id}/>
}

function WorkspaceServers({workspaceId}:{workspaceId:string}) {
  const [servers,setServers] = useState<ManagedServer[]>([])
  const [draft,setDraft] = useState<Draft|null>(null)
  const [busy,setBusy] = useState(false)
  const [loading,setLoading] = useState(Boolean(window.desktopManagedServers))
  const [search,setSearch] = useState('')
  const [message,setMessage] = useState('')
  const [error,setError] = useState(window.desktopManagedServers ? '' : 'Server management is available in Electron desktop only.')
  const [sync,setSync]=useState('')
  useEffect(()=>{
    const b=window.desktopManagedServers
    if(!b?.vault)return
    let alive=true
    let last=''
    async function status(){
      try{
        const next=await b?.vault(workspaceId,{action:'status',passphrase:''})
        if(!alive||next===last)return
        last=next??''
        setSync(last)
        if(next?.startsWith('Synced') && b) {
          const data=await b.list(workspaceId)
          if(alive)setServers(data)
        }
      }catch{if(alive&&last)setSync('Check sync connection.')}
    }
    void status()
    const timer=setInterval(()=>void status(),30000)
    return ()=>{alive=false;clearInterval(timer)}
  },[workspaceId])
  const [observed,setObserved] = useState('')
  const [probed,setProbed] = useState(false)
  const [selectedId,setSelectedId] = useState<string|null>(null)
  const [tab,setTab] = useState<'overview'|'docker'|'odoo'|'postgres'>('overview')
  const [metrics,setMetrics] = useState<ServerMetrics|null>(null)

  async function bridge() {
    if (!window.desktopManagedServers) throw new Error('Server management bridge is unavailable. Use the desktop application.')
    return window.desktopManagedServers
  }

  async function refresh() {
    const b = await bridge()
    setServers(await b.list(workspaceId))
  }

  useEffect(() => {
    let alive = true
    const b = window.desktopManagedServers
    if (!b) return
    void b.list(workspaceId).then(data => {if(alive)setServers(data)}).catch(e => {if(alive)setError(e instanceof Error?e.message:'Unable to list servers.')}).finally(()=>{if(alive)setLoading(false)})
    return () => {alive=false}
  },[workspaceId])

  async function run(operation:()=>Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {await operation()}
    catch (e) {setError(e instanceof Error?e.message:'Server operation failed.')}
    finally {setBusy(false)}
  }

  function edit(row?:ManagedServer) {
    setObserved('')
    setProbed(false)
    setMetrics(null)
    setSelectedId(null)
    setError('')
    setMessage('')
    setDraft(row?{...blank,...row,keyName:''}:{...blank})
  }

  function patch<K extends keyof Draft>(key:K,value:Draft[K]) {
    setDraft(old=>old?{...old,[key]:value,
      ...(['host','port','username','authType'].includes(key)?{fingerprint:''}:{})}:null)
    setObserved('')
    setProbed(false)
  }

  async function chooseKey() {
    await run(async()=>{
      const b=await bridge()
      const result=await b.chooseKey(workspaceId)
      if(result){setDraft(old=>old?{...old,keyToken:result.token,keyName:result.name}:null);setProbed(false)}
    })
  }

  function probe() {
    if(!draft)return
    const value=draft
    void run(async()=>{
      const b=await bridge()
      const result:ServerProbe=await b.probe(workspaceId,value)
      setObserved(result.fingerprint)
      setProbed(result.trusted)
      if(result.trusted){setMetrics(result.metrics??null);setMessage('SSH identity verified and read-only metrics received.')}
      else {setMessage('SSH host key discovered. Verify the fingerprint before trusting this server.')}
    })
  }

  function save() {
    if(!draft)return
    const value=draft
    void run(async()=>{
      const b=await bridge()
      await b.save(workspaceId,value)
      await refresh()
      setDraft(null)
      setObserved('')
      setProbed(false)
      setMetrics(null)
      setMessage('Server saved in encrypted local storage.')
    })
  }

  function loadMetrics(id:string) {
    void run(async()=>{
      const b=await bridge()
      const result=await b.metrics(workspaceId,id)
      if(!result.trusted||!result.metrics)throw new Error('Could not verify the saved server.')
      setTab('overview')
      setSelectedId(id)
      setMetrics(result.metrics)
      setDraft(null)
      setMessage('Server metrics updated.')
    })
  }

  function remove(item:ManagedServer) {
    if(!window.confirm(`Remove '${item.name}' and its saved SSH credentials from this device?`))return
    void run(async()=>{
      const b=await bridge()
      await b.remove(workspaceId,item.id)
      await refresh()
      if(selectedId===item.id){setSelectedId(null);setMetrics(null)}
      if(draft?.id===item.id)setDraft(null)
      setMessage('Server removed from this device.')
    })
  }

  const selected = servers.find(s=>s.id===selectedId)
  const rows=servers.filter(s=>`${s.name} ${s.host} ${s.username}`.toLowerCase().includes(search.toLowerCase()))
  return <PageContainer className="gap-3 text-[12px]">
    <PageHeader title="Servers" description="SSH connections, resource monitoring, Docker, Odoo and PostgreSQL management."/>
    <div className="flex min-w-0 flex-wrap items-center gap-2 border-b border-border pb-2">
      <span className="text-muted-foreground">{servers.length} saved server{servers.length===1?'':'s'} · Encrypted on this device</span>
      <div className="flex-1"/>
      {sync&&<span role="status">{sync}</span>}
      <ServerVault busy={busy} onTransfer={(action,passphrase)=>void run(async()=>{
        const b=await bridge()
        const note=await b.vault(workspaceId,{action,passphrase})
        if(action==='sync'||action==='stop')setSync(action==='stop'?'':note)
        setMessage(note)
        await refresh()
      })}/>
      <input aria-label="Search servers"  className={`${fieldClass} max-w-[200px]`} placeholder="Search servers" value={search} onChange={e=>setSearch(e.target.value)}/>
      <IconButton icon={RefreshCw} label="Reload servers" disabled={busy} onClick={()=>void run(refresh)}/>
      <IconButton icon={Plus} label="Add server" disabled={busy} onClick={()=>edit()}/>
    </div>
    {error&&<p role="alert" className="rounded border border-destructive/40 bg-destructive/5 p-2 text-destructive">{error}</p>}
    {message&&<p role="status" className="rounded border border-border bg-muted/40 p-2">{message}</p>}
    <div className="flex flex-wrap items-start gap-3">
      <section className="min-w-[420px] flex-1 overflow-x-auto rounded-[6px] border border-border bg-background" aria-label="Managed servers">
        <table className="w-full text-left text-[12px]">
          <thead className="bg-muted"><tr>{['Name','Host','SSH','Identity','Actions'].map(v=><th key={v} className="p-2 font-medium">{v}</th>)}</tr></thead>
          <tbody>{rows.map(item=><tr key={item.id} className="border-t border-border data-[selected=true]:bg-muted/60" data-selected={item.id===selectedId}>
            <td className="p-2 font-medium">{item.name}</td>
            <td className="p-2">{item.host}:{item.port}</td>
            <td className="p-2">{item.username} · {item.authType==='key'?'Key':'Password'}</td>
            <td className="p-2"><span className="inline-flex items-center gap-1" title={item.fingerprint}><ShieldCheck size={13}/> Pinned</span></td>
            <td className="flex gap-0 p-1">
              <IconButton icon={Activity} label="Monitor server" disabled={busy} onClick={()=>loadMetrics(item.id)}/>
              <IconButton icon={Container} label="Manage Docker" disabled={busy} onClick={()=>{setDraft(null);setSelectedId(item.id);setTab('docker');setMetrics(null);setMessage('');setError('')}}/>
              <IconButton icon={Pencil} label="Edit server" disabled={busy} onClick={()=>edit(item)}/>
              <IconButton icon={Trash2} label="Remove server" disabled={busy} onClick={()=>remove(item)}/>
            </td>
          </tr>)}</tbody>
        </table>
        {loading?<p className="p-4 text-muted-foreground">Loading servers…</p>:!rows.length?<p className="p-4 text-muted-foreground">No servers found. Use + to add a Linux server.</p>:null}
      </section>
      {draft&&<form className="w-[340px] shrink-0 rounded-[6px] border border-border bg-background p-3" onSubmit={e=>{e.preventDefault();save()}}>
        <div className="mb-3 flex items-center gap-2 font-semibold"><ServerCog size={15}/>{draft.id?'Edit server':'New server'}<div className="flex-1"/><IconButton icon={X} label="Close" onClick={()=>setDraft(null)} disabled={busy}/></div>
        <fieldset disabled={busy} className="flex flex-col gap-2.5">
          <label className="flex flex-col gap-1">Name<input required maxLength={100} className={fieldClass} value={draft.name} onChange={e=>patch('name',e.target.value)} placeholder="Production VPS"/></label>
          <div className="grid grid-cols-[1fr_84px] gap-2">
            <label className="flex flex-col gap-1">Hostname / IP<input required className={fieldClass} value={draft.host} onChange={e=>patch('host',e.target.value)} placeholder="server.example.com"/></label>
            <label className="flex flex-col gap-1">SSH port<input required type="number" min="1" max="65535" className={fieldClass} value={draft.port} onChange={e=>patch('port',Number(e.target.value))}/></label>
          </div>
          <label className="flex flex-col gap-1">SSH username<input required className={fieldClass} value={draft.username} onChange={e=>patch('username',e.target.value)}/></label>
          <label className="flex flex-col gap-1">Authentication<select className={fieldClass} value={draft.authType} onChange={e=>patch('authType',e.target.value as Draft['authType'])}><option value="key">SSH private key</option><option value="password">Password</option></select></label>
          {draft.authType==='password'
            ? <label className="flex flex-col gap-1">Password {draft.id?'(blank keeps saved password)':''}<input type="password" autoComplete="new-password" required={!draft.id} className={fieldClass} value={draft.password??''} onChange={e=>patch('password',e.target.value)}/></label>
            : <><button type="button" className="flex items-center justify-center gap-2 rounded border border-border px-2 py-2 hover:bg-muted" onClick={()=>void chooseKey()}><KeyRound size={14}/>{draft.keyName|| (draft.id?'Keep saved key or choose a new one':'Choose private key file')}</button><label className="flex flex-col gap-1">Key passphrase (optional)<input type="password" autoComplete="new-password" className={fieldClass} value={draft.passphrase??''} onChange={e=>patch('passphrase',e.target.value)}/></label></>}
          <div className="rounded border border-border bg-muted/40 p-2 text-[11px]">
            <div className="flex items-center gap-1 font-semibold"><ShieldCheck size={14}/> SSH fingerprint</div>
            <p className="mt-1 whitespace-normal break-all font-mono text-xs">{draft.fingerprint||'Not trusted yet'}</p>
            {observed && observed!==draft.fingerprint && <div className="mt-2 flex flex-col gap-2"><div className="flex items-start gap-1 text-amber-700 dark:text-amber-400"><ShieldAlert size={14} className="shrink-0"/>Verify this fingerprint through a trusted channel before approving.</div><p className="whitespace-normal break-all font-mono text-xs">{observed}</p><button type="button" className="rounded border border-border bg-background p-2" onClick={()=>{patch('fingerprint',observed);setObserved('')}}>I verified this fingerprint — trust host</button></div>}
          </div>
          <div className="flex gap-2"><button type="button" disabled={busy} onClick={probe} className="flex flex-1 items-center justify-center gap-1 rounded border border-border px-2 py-2 hover:bg-muted"><Wifi size={14}/> Test SSH</button><button disabled={busy||!draft.fingerprint||!probed} type="submit" className="flex-1 rounded bg-primary px-2 py-2 text-primary-foreground disabled:opacity-40">Save server</button></div>
        </fieldset>
        <p className="mt-3 text-[11px] text-muted-foreground">First test discovers the host key without authenticating. Verify and trust the key, then test again before saving. Requires Python 3 on Linux servers.</p>
      </form>}
    </div>
    {!draft && selected && <section className="min-w-0 rounded-md border border-border bg-background p-3">
      <div className="mb-3 flex flex-wrap items-center gap-2 border-b pb-2">
        <span className="truncate font-semibold">{selected.name} · {selected.host}</span>
        <Button size="sm" variant={tab==='overview'?'secondary':'ghost'} aria-pressed={tab==='overview'} disabled={busy} onClick={()=>loadMetrics(selected.id)}><Activity/>Overview</Button>
        <Button size="sm" variant={tab==='docker'?'secondary':'ghost'} aria-pressed={tab==='docker'} disabled={busy} onClick={()=>{setTab('docker');setMessage('')}}><Container/>Docker</Button>
        <Button size="sm" variant={tab==='odoo'?'secondary':'ghost'} aria-pressed={tab==='odoo'} disabled={busy} onClick={()=>{setTab('odoo');setMessage('')}}><Boxes/>Odoo Instances</Button>
        <Button size="sm" variant={tab==='postgres'?'secondary':'ghost'} aria-pressed={tab==='postgres'} disabled={busy} onClick={()=>{setTab('postgres');setMessage('')}}><Database/>Managed Database</Button>
        <div className="flex-1"/>
        <IconButton icon={X} label="Close server details" disabled={busy} onClick={()=>{setMetrics(null);setSelectedId(null);setMessage('')}}/>
      </div>
      {tab==='postgres' ? <PostgresPanel key={selected.id+selected.updatedAt} workspaceId={workspaceId} server={selected}/> : tab==='odoo' ? <OdooPanel key={selected.id+selected.updatedAt} workspaceId={workspaceId} server={selected}/> : tab==='docker' ? <DockerPanel key={selected.id+selected.updatedAt} workspaceId={workspaceId} server={selected}/> : metrics && <div>
        <div className="text-muted-foreground">{metrics.hostname} · {metrics.os}</div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {([['CPU',`${metrics.cpuPercent}% (${metrics.cores} cores)`],['RAM',`${humanBytes(metrics.memoryUsed)} / ${humanBytes(metrics.memoryTotal)}`],['Disk',`${humanBytes(metrics.diskUsed)} / ${humanBytes(metrics.diskTotal)}`],['Uptime',`${Math.floor(metrics.uptimeSeconds/86400)} ${Math.floor(metrics.uptimeSeconds/86400)===1?"day":"days"}`]] as const).map(([label,value])=><div key={label} className="rounded border border-border p-2"><div className="text-muted-foreground">{label}</div><div className="mt-1 font-medium">{value}</div></div>)}
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">Read-only Linux resource metrics. No deployment or remote write commands.</p>
      </div>}
    </section>}
  </PageContainer>
}
