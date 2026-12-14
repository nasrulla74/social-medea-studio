import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Brand, BrandKnowledge } from '@social-medea/shared-types'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { request } from '@/features/ai/request'
import { invalidateClientData } from '../../hooks/client-cache'

type Props = { brand: Brand; workspace: string; writable: boolean; close: (saved: boolean) => void }
type Snapshot = { updatedAt: string; knowledge: BrandKnowledge }
const tabs = ['Business', 'Products & services', 'FAQs', 'Documents', 'AI instructions'] as const
const field = 'block mt-1 w-full rounded-md border bg-background p-2 text-sm'
const card = 'rounded-lg border bg-muted/20 p-3 space-y-2'
export function Knowledge({ brand, workspace, writable, close }: Props) {
  const qc = useQueryClient()
  const identity = { clientId: brand.clientId, brandId: brand.id }
  const initial = useQuery({
    queryKey: ['knowledge', workspace, brand.id],
    queryFn: () => request<Snapshot>(workspace, 'POST', '/brand-studio/knowledge', identity),
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  })
  const [draft, setDraft] = useState<BrandKnowledge>()
  const [tab, select] = useState<(typeof tabs)[number]>('Business')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [filter, search] = useState('')
  const data = draft ?? initial.data?.knowledge
  const readonly = !writable || !!brand.archivedAt
  function patch(changes: Partial<BrandKnowledge>) {
    if (data) setDraft({ ...data, ...changes })
    setError('')
  }
  function dismiss() {
    if (!busy && (!draft || window.confirm('Discard unsaved brand knowledge changes?'))) close(false)
  }
  async function save() {
    if (!draft || readonly || busy) return
    setBusy(true)
    setError('')
    try {
      if (draft.approved.some((w) => draft.prohibited.some((v) => v.toLowerCase() === w.toLowerCase())))
        throw Error('Remove overlapping approved and prohibited terms.')
      if (JSON.stringify(draft).length > 400000) throw Error('Reduce knowledge to 400,000 characters.')
      if (
        draft.offerings.some(
          (p) =>
            !p.name.trim() ||
            !/^([0-9]{1,10}(\.[0-9]{1,2})?)?$/.test(p.price) ||
            !/^(?:[A-Z]{3})$/.test(p.currency),
        )
      )
        throw Error('Check product names, prices and three-letter currency codes.')
      if (draft.faqs.some((f) => !f.question.trim() || !f.answer.trim()))
        throw Error('Complete each FAQ question and answer.')
      if (draft.documents.some((d) => !d.title.trim() || !d.text.trim()))
        throw Error('Give every document a title and text.')
      await request(workspace, 'POST', '/brand-studio/knowledge/save', {
        ...identity,
        updatedAt: initial.data?.updatedAt,
        knowledge: draft,
      })
      await invalidateClientData(qc, brand.clientId)
      close(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.')
    } finally {
      setBusy(false)
    }
  }
  async function upload(file: File) {
    if (!data || busy || readonly) return
    setBusy(true)
    try {
      if (!/\.(txt|md|csv)$/i.test(file.name) || file.size > 160000)
        throw Error('Choose a UTF-8 TXT, MD or CSV file up to 160 KB.')
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      if (text.includes('\0') || !text.trim() || text.length > 40000)
        throw Error('Import 1–40,000 characters of plain text.')
      patch({ documents: [...data.documents, { title: file.name.slice(0, 180), text, allowAI: false }] })
      search('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not import file.')
    } finally {
      setBusy(false)
    }
  }
  function matches(values: string[]) {
    return values.join(' ').toLowerCase().includes(filter.toLowerCase())
  }
  const input = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    maxLength: number,
    rows = 0,
  ) => (
    <label className="block">
      {label}
      {rows ? (
        <textarea
          className={field}
          rows={rows}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          className={field}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  )
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) dismiss()
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        className="sm:max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <DialogHeader>
          <DialogTitle>Brand knowledge · {brand.name}</DialogTitle>
          <DialogDescription>
            {readonly ? 'Read only' : 'Save changes to share these references across your workspace.'}
          </DialogDescription>
        </DialogHeader>
        {initial.isPending && <p>Loading knowledge…</p>}
        {initial.error && <p role="alert">{initial.error.message}</p>}
        {data && (
          <>
            <div className="flex flex-wrap gap-1 border-b pb-2">
              {tabs.map((t) => (
                <Button
                  key={t}
                  size="sm"
                  variant={tab === t ? 'secondary' : 'ghost'}
                  onClick={() => {
                    select(t)
                    search('')
                  }}
                >
                  {t}
                </Button>
              ))}
            </div>
            {tab !== tabs[0] && tab !== tabs[4] && (
              <input
                type="search"
                placeholder="Filter entries"
                className={field}
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
            )}
            <div key={tab} className="min-h-0 overflow-y-auto p-1">
              <fieldset disabled={busy || readonly} className="space-y-3 text-xs">
                {tab === tabs[0] && (
                  <>
                    <p className="text-muted-foreground">
                      Include opening hours, locations, contact channels, booking details and policies.
                      Keep passwords and private customer details out of this profile.
                    </p>
                    {input(
                      'Business information',
                      data.business,
                      (business) => patch({ business }),
                      5000,
                      10,
                    )}
                    <p>
                      {data.offerings.length} products and services · {data.faqs.length} FAQs ·{' '}
                      {data.documents.length} documents
                    </p>
                  </>
                )}
                {tab === tabs[1] && (
                  <>
                    {!readonly && (
                      <Button
                        disabled={data.offerings.length >= 100}
                        onClick={() => {
                          search('')
                          patch({
                            offerings: [
                              { kind: 'Product', name: '', description: '', price: '', currency: 'MVR' },
                              ...data.offerings,
                            ],
                          })
                        }}
                      >
                        Add product or service
                      </Button>
                    )}
                    {data.offerings.map((p, i) => {
                      const update = (changes: Partial<typeof p>) =>
                        patch({
                          offerings: data.offerings.map((o, j) => (j === i ? { ...p, ...changes } : o)),
                        })
                      return (
                        <section
                          hidden={!matches([p.name, p.description, p.kind])}
                          key={i}
                          className={card}
                        >
                          <div className="grid grid-cols-2 gap-2">
                            <label>
                              Type
                              <select
                                className={field}
                                value={p.kind}
                                onChange={(e) =>
                                  update({ kind: e.target.value === 'Product' ? 'Product' : 'Service' })
                                }
                              >
                                <option>Product</option>
                                <option>Service</option>
                              </select>
                            </label>
                            {input('Name', p.name, (name) => update({ name }), 150)}
                            {input('Price (optional)', p.price, (price) => update({ price }), 13)}
                            {input(
                              'Currency',
                              p.currency,
                              (v) => update({ currency: v.toUpperCase() }),
                              3,
                            )}
                          </div>
                          {input(
                            'Description',
                            p.description,
                            (description) => update({ description }),
                            2000,
                            2,
                          )}
                          {!readonly && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                patch({ offerings: data.offerings.filter((_, j) => i !== j) })
                              }
                            >
                              Remove item
                            </Button>
                          )}
                        </section>
                      )
                    })}
                  </>
                )}
                {tab === tabs[2] && (
                  <>
                    {!readonly && (
                      <Button
                        disabled={data.faqs.length >= 100}
                        onClick={() => {
                          search('')
                          patch({ faqs: [{ question: '', answer: '' }, ...data.faqs] })
                        }}
                      >
                        Add FAQ
                      </Button>
                    )}
                    {data.faqs.map((f, i) => (
                      <section hidden={!matches([f.question, f.answer])} key={i} className={card}>
                        {input(
                          'Question',
                          f.question,
                          (question) =>
                            patch({ faqs: data.faqs.map((o, j) => (i === j ? { ...f, question } : o)) }),
                          500,
                        )}
                        {input(
                          'Answer',
                          f.answer,
                          (answer) =>
                            patch({ faqs: data.faqs.map((o, j) => (i === j ? { ...f, answer } : o)) }),
                          3000,
                          4,
                        )}
                        {!readonly && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => patch({ faqs: data.faqs.filter((_, j) => i !== j) })}
                          >
                            Remove FAQ
                          </Button>
                        )}
                      </section>
                    ))}
                  </>
                )}
                {tab === tabs[3] && (
                  <>
                    <p>
                      Import text only · TXT, MD or CSV · up to 40,000 characters each. Only marked
                      documents can be included in AI analysis.
                    </p>
                    {!readonly && (
                      <div className="flex gap-2 items-center">
                        <Button
                          disabled={data.documents.length >= 30}
                          onClick={() => {
                            search('')
                            patch({
                              documents: [{ title: '', text: '', allowAI: false }, ...data.documents],
                            })
                          }}
                        >
                          Add document
                        </Button>
                        <input
                          disabled={data.documents.length >= 30}
                          aria-label="Import text file"
                          type="file"
                          accept=".txt,.md,.csv"
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            e.target.value = ''
                            if (f) void upload(f)
                          }}
                        />
                      </div>
                    )}
                    {data.documents.map((d, i) => {
                      const update = (changes: Partial<typeof d>) =>
                        patch({
                          documents: data.documents.map((o, j) => (j === i ? { ...d, ...changes } : o)),
                        })
                      return (
                        <section hidden={!matches([d.title, d.text])} key={i} className={card}>
                          {input('Title', d.title, (title) => update({ title }), 180)}
                          {input('Document text', d.text, (text) => update({ text }), 40000, 6)}
                          <div className="flex justify-between">
                            <label>
                              <input
                                type="checkbox"
                                checked={d.allowAI}
                                onChange={(e) => update({ allowAI: e.target.checked })}
                              />{' '}
                              Allow AI analysis
                            </label>
                            {!readonly && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  patch({ documents: data.documents.filter((_, j) => i !== j) })
                                }
                              >
                                Remove document
                              </Button>
                            )}
                          </div>
                        </section>
                      )
                    })}
                  </>
                )}
                {tab === tabs[4] && (
                  <>
                    <p>
                      These guidelines are included in every brand analysis. Enter one item per line, up
                      to 40 items of 150 characters each.
                    </p>
                    {input(
                      'Brand AI instructions',
                      data.instructions,
                      (instructions) => patch({ instructions }),
                      5000,
                      5,
                    )}
                    {(['pillars', 'approved', 'prohibited'] as const).map((key, i) => (
                      <label key={key} className="block">
                        {['Content pillars', 'Approved terminology', 'Prohibited terminology'][i]}
                        <textarea
                          className={field}
                          rows={4}
                          defaultValue={data[key].join('\n')}
                          onChange={(e) =>
                            patch({
                              [key]: Array.from(
                                new Set(
                                  e.target.value
                                    .split('\n')
                                    .map((v) => v.trim())
                                    .filter(Boolean),
                                ),
                              ),
                            })
                          }
                        />
                      </label>
                    ))}
                  </>
                )}
              </fieldset>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={dismiss}>
            Close
          </Button>
          {!readonly && (
            <Button disabled={!draft || busy} onClick={() => void save()}>
              {busy ? 'Working…' : 'Save knowledge'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
