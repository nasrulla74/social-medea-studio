import { BrandIntelligence } from '../components/brands/BrandIntelligence'
import type { BrandRequest } from '../schemas/brand.schema'
import { Knowledge } from '../components/brands/Knowledge'
import { Sparkles, BookOpen } from 'lucide-react'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Archive, ArchiveRestore, Copy, Plus, RefreshCw, Share2, X, Pencil } from 'lucide-react'
import { BRAND_STATUS_LABELS, CLIENT_INDUSTRY_LABELS, type Brand } from '@social-medea/shared-types'
import { useAuth } from '@/features/auth/context/auth-context'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { clientService } from '../services'
import { useSaveBrand, useArchiveBrand } from '../hooks/use-client-brands'
import { BrandFormDialog } from '../components/brands/BrandFormDialog'
import { BrandDetailsPanel } from '../components/brands/BrandDetailsPanel'
import { ClientSocialAccountsPanel } from '../components/social-accounts/ClientSocialAccountsPanel'

const control = 'h-8 rounded-md border bg-background px-2 text-xs max-w-full'
function completeness(b: Brand) {
  const checks = {
    Description: b.description,
    Industry: b.industry,
    Logo: b.visualIdentity?.logos.primaryUrl,
    Color: b.visualIdentity?.primaryColor?.hex,
    Typography: b.visualIdentity?.typography.headingFont,
    Strategy: b.mission || b.vision,
    Voice: b.voice?.tones.length || b.voice?.writingStyle,
    Audience: b.audiences.length,
    Guidelines: b.contentGuidelines?.additionalInstructions || b.contentGuidelines?.keywords.length,
    Website: b.website,
  }
  const missing = Object.entries(checks)
    .filter(([, value]) => !value)
    .map(([k]) => k)
  return { score: 100 - missing.length * 10, missing }
}
export function BrandStudio() {
  const auth = useAuth()
  return auth ? (
    <Studio key={auth.workspace.id} workspace={auth.workspace.id} role={auth.workspace.role} />
  ) : null
}
function Studio({ workspace, role }: { workspace: string; role: string }) {
  const directory = useQuery({
    queryKey: ['brand-studio', workspace],
    queryFn: () => clientService.brandDirectory(),
    retry: false,
  })
  const [client, setClient] = useState('')
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [accounts, setAccounts] = useState(false)
  const [message, setMessage] = useState('')
  const [knowledge, setKnowledge] = useState<Brand | null>(null)
  const [analysis, setAnalysis] = useState<Brand | null>(null)
  const [form, setForm] = useState<{
    clientId: string
    brand?: Brand
    copy?: boolean
    suggestions?: Partial<BrandRequest>
  } | null>(null)
  const [target, setTarget] = useState<Brand | null>(null)
  const save = useSaveBrand(form?.clientId ?? '')
  const archive = useArchiveBrand(target?.clientId ?? '')
  const admin = ['admin', 'owner'].includes(role)
  const writable = admin || role === 'manager'
  const online = useOnlineStatus()
  const blocked = !writable || !online || save.isPending || archive.isPending || directory.isFetching
  const clients = directory.data ?? []
  const rows = clients.flatMap((c) => c.brands.map((b) => ({ b, c })))
  const visible = rows.filter(
    ({ b, c }) =>
      (!client || client === c.id) &&
      (status ? status === b.status : !b.archivedAt) &&
      [
        b.name,
        b.code,
        c.name,
        c.code,
        b.tagline,
        b.industry && CLIENT_INDUSTRY_LABELS[b.industry],
        ...b.tags,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const current = visible.find(({ b }) => b.id === selected)?.b
  function open(id: string, social = false) {
    setSelected(id)
    setAccounts(social)
  }
  function edit(b: Brand) {
    setForm({ clientId: b.clientId, brand: b })
  }
  return (
    <PageContainer>
      <PageHeader
        title="Brand Studio"
        description="Manage brand profiles, audiences and social accounts across clients."
        actions={
          <>
            <IconButton
              icon={RefreshCw}
              label="Refresh brands"
              disabled={directory.isFetching}
              onClick={() => void directory.refetch()}
            />
            {writable && (
              <Button
                size="sm"
                disabled={blocked || !clients.length}
                onClick={() =>
                  setForm({ clientId: client || (clients.length === 1 ? clients[0].id : '') })
                }
              >
                <Plus />
                New brand
              </Button>
            )}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          className={control}
          aria-label="Filter by client"
          value={client}
          onChange={(e) => {
            setClient(e.target.value)
            open('')
          }}
        >
          <option value="">All clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.code}
            </option>
          ))}
        </select>
        <select
          className={control}
          aria-label="Brand status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All current</option>
          {Object.entries(BRAND_STATUS_LABELS).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <input
          type="search"
          className={control + ' w-64'}
          placeholder="Search brands, industries or tags"
          aria-label="Search brands"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <span className="ml-auto text-muted-foreground">
          {visible.length} of {rows.length} brands
        </span>
      </div>
      {message && (
        <p role="status" className="text-xs">
          {message}
        </p>
      )}
      {directory.error && <p role="alert">{directory.error.message}</p>}
      {directory.isPending ? (
        <p>Loading brands…</p>
      ) : (
        directory.data && (
          <div className="flex flex-col items-start gap-3 xl:flex-row">
            <div className="w-full min-w-0 overflow-auto rounded-lg border bg-card">
              <table className="w-full whitespace-nowrap text-left text-xs">
                <thead className="bg-muted text-muted-foreground">
                  <tr>
                    {['Brand', 'Client', 'Status', 'Profile', 'Actions'].map((h) => (
                      <th key={h} className="px-3 py-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map(({ b, c }) => {
                    const { score, missing } = completeness(b)
                    return (
                      <tr
                        key={b.id}
                        className={
                          'border-t hover:bg-muted/50 ' + (current?.id === b.id ? 'bg-muted' : '')
                        }
                      >
                        <td className="px-3 py-2">
                          <button
                            onClick={() => open(b.id)}
                            className="flex items-center gap-2 text-left"
                          >
                            <span
                              className="h-8 w-1.5 rounded-full bg-muted-foreground"
                              style={{ backgroundColor: b.visualIdentity?.primaryColor?.hex }}
                            />
                            <span className="font-medium hover:underline">
                              {b.name}
                              <span className="block text-muted-foreground font-normal">
                                {b.code}
                                {b.isPrimary ? ' · Primary' : ''}
                              </span>
                            </span>
                          </button>
                        </td>
                        <td className="px-3">{c.name}</td>
                        <td className="px-3">{BRAND_STATUS_LABELS[b.status]}</td>
                        <td className="px-3" title={missing.join(', ')}>
                          {score}%
                          <div className="h-1 w-16 rounded bg-muted-foreground/20">
                            <div className="h-full rounded bg-teal-500" style={{ width: score + '%' }} />
                          </div>
                        </td>
                        <td className="px-2">
                          <div className="flex">
                            <IconButton
                              icon={Share2}
                              label="Social accounts"
                              onClick={() => open(b.id, true)}
                            />
                            {writable && !b.archivedAt && (
                              <>
                                <IconButton
                                  icon={Pencil}
                                  label="Edit brand"
                                  disabled={blocked}
                                  onClick={() => edit(b)}
                                />
                                <IconButton
                                  icon={Copy}
                                  label="Duplicate brand"
                                  disabled={blocked}
                                  onClick={() =>
                                    setForm({
                                      clientId: c.id,
                                      brand: {
                                        ...b,
                                        name: b.name + ' copy',
                                        status: 'draft',
                                        isPrimary: false,
                                      },
                                      copy: true,
                                    })
                                  }
                                />
                              </>
                            )}
                            {admin && (
                              <IconButton
                                icon={b.archivedAt ? ArchiveRestore : Archive}
                                label={b.archivedAt ? 'Restore brand' : 'Archive brand'}
                                disabled={blocked}
                                onClick={() => {
                                  archive.reset()
                                  setTarget(b)
                                }}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {!visible.length && (
                <p className="p-6 text-sm text-muted-foreground">
                  {!clients.length
                    ? 'Create a client in Clients first.'
                    : rows.length
                      ? 'No matching brands.'
                      : 'Choose New brand to create a profile.'}
                </p>
              )}
            </div>
            {current && !accounts && (
              <div className="w-full shrink-0 space-y-2 xl:w-[300px]">
                <div className="rounded-lg border p-3 text-xs">
                  <strong>{completeness(current).score}% complete</strong>
                  <p className="mt-1 text-muted-foreground">
                    {completeness(current).missing.join(' · ') || 'All profile fields complete'}
                  </p>
                  <Button className="mt-2" variant="outline" size="sm" onClick={() => setAccounts(true)}>
                    <Share2 />
                    Social accounts
                  </Button>
                </div>
                <Button variant="outline" className="w-full" onClick={() => setKnowledge(current)}>
                  <BookOpen />
                  Brand knowledge
                </Button>
                {admin && !current.archivedAt && (
                  <Button disabled={blocked} className="w-full" onClick={() => setAnalysis(current)}>
                    <Sparkles />
                    AI brand intelligence
                  </Button>
                )}
                <BrandDetailsPanel
                  brand={current}
                  disabled={blocked}
                  onClose={() => open('')}
                  onEdit={() => edit(current)}
                />
              </div>
            )}
          </div>
        )
      )}
      {current && accounts && (
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <strong>{current.name}</strong>
            <Button variant="outline" size="sm" onClick={() => setAccounts(false)}>
              View profile
            </Button>
            <IconButton icon={X} label="Close accounts" onClick={() => open('')} />
          </div>
          <ClientSocialAccountsPanel
            key={current.id}
            clientId={current.clientId}
            scopedBrand={current.id}
            readOnly={!writable || !!current.archivedAt}
          />
        </section>
      )}
      {knowledge && (
        <Knowledge
          brand={knowledge}
          workspace={workspace}
          writable={writable && online}
          close={(saved) => {
            if (saved) setMessage(knowledge.name + ' knowledge saved.')
            setKnowledge(null)
          }}
        />
      )}
      {analysis && admin && (
        <BrandIntelligence
          workspace={workspace}
          brand={analysis}
          close={() => setAnalysis(null)}
          review={(suggestions) => {
            setForm({ clientId: analysis.clientId, brand: analysis, suggestions })
            setAnalysis(null)
          }}
        />
      )}
      {form &&
        (form.clientId ? (
          <BrandFormDialog
            brand={form.brand}
            suggestions={form.suggestions}
            isOnline={online}
            isPending={save.isPending}
            onClose={() => setForm(null)}
            onSubmit={async (request) => {
              const result = await save.mutateAsync({
                id: form.copy ? undefined : form.brand?.id,
                request,
              })
              setMessage(result.name + ' saved.')
              setForm(null)
              setQuery('')
              setStatus('')
              open(result.id)
            }}
          />
        ) : (
          <Dialog
            open
            onOpenChange={(v) => {
              if (!v) setForm(null)
            }}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New brand</DialogTitle>
                <DialogDescription>Choose the client that owns this brand.</DialogDescription>
              </DialogHeader>
              <select
                className={control}
                aria-label="Brand owner"
                value=""
                onChange={(e) => setForm({ clientId: e.target.value })}
              >
                <option value="" disabled>
                  Select client
                </option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.code}
                  </option>
                ))}
              </select>
            </DialogContent>
          </Dialog>
        ))}
      {target && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v && !archive.isPending) setTarget(null)
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {target.archivedAt ? 'Restore' : 'Archive'} {target.name}?
              </DialogTitle>
              <DialogDescription>
                Publishing will remain disabled until enabled separately.
              </DialogDescription>
            </DialogHeader>
            {archive.error && <p role="alert">{archive.error.message}</p>}
            <DialogFooter>
              <Button variant="outline" disabled={archive.isPending} onClick={() => setTarget(null)}>
                Cancel
              </Button>
              <Button
                disabled={blocked}
                onClick={() =>
                  archive.mutate(
                    { id: target.id, archived: !target.archivedAt },
                    {
                      onSuccess: () => {
                        setMessage(target.name + (target.archivedAt ? ' restored.' : ' archived.'))
                        setTarget(null)
                        open('')
                      },
                    },
                  )
                }
              >
                {target.archivedAt ? 'Restore' : 'Archive'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </PageContainer>
  )
}
