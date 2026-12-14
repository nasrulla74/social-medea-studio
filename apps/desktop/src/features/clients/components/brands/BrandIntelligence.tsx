import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'
import type { Brand } from '@social-medea/shared-types'
import { request } from '@/features/ai/request'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import type { BrandRequest } from '../../schemas/brand.schema'

type Report = {
  analysis: string
  missing: string[]
  voiceGuidelines: string
  contentInstructions: string
  contentPillars: string[]
  hashtags: string[]
  audiences: Brand['audiences']
}
type Connection = { id: string; name: string; provider: string; active: boolean; model: string }
const control = 'w-full rounded-md border bg-background p-2 text-sm'
export function BrandIntelligence({
  brand,
  workspace,
  close,
  review,
}: {
  brand: Brand
  workspace: string
  close: () => void
  review: (suggestions: Partial<BrandRequest>) => void
}) {
  const connections = useQuery({
    queryKey: ['ai-connections', workspace],
    queryFn: () => request<Connection[]>(workspace, 'GET', '/ai-connections'),
    retry: false,
  })
  const available = connections.data?.filter((c) => c.active) ?? []
  const [choice, choose] = useState('')
  const ai =
    available.find((c) => c.id === choice) ??
    (!choice ? (available.find((c) => c.name === 'openai-key') ?? available[0]) : undefined)
  const [includeKnowledge, setIncludeKnowledge] = useState(false)
  const [brief, setBrief] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [report, setReport] = useState<Report>()
  const [selected, setSelected] = useState<string[]>([])
  async function generate() {
    if (!ai || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await request<Report>(workspace, 'POST', '/brand-studio/analyze', {
        clientId: brand.clientId,
        brandId: brand.id,
        updatedAt: brand.updatedAt,
        connectionId: ai.id,
        brief,
        includeKnowledge,
      })
      setReport(result)
      setSelected([])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Generation failed.')
    } finally {
      setBusy(false)
    }
  }
  const check = (key: string, label: string, value: string, previous?: string | null) => (
    <label key={key} className="flex items-start gap-3 rounded-lg border p-3">
      <input
        type="checkbox"
        checked={selected.includes(key)}
        disabled={busy}
        onChange={(e) =>
          setSelected(e.target.checked ? [...selected, key] : selected.filter((v) => v !== key))
        }
      />
      <span className="min-w-0 space-y-1">
        <strong>{label}</strong>
        {previous && (
          <span className="block whitespace-pre-wrap text-muted-foreground">Current · {previous}</span>
        )}
        <span className="block whitespace-pre-wrap break-words">{value}</span>
      </span>
    </label>
  )
  const norm = (s: string) => s.toLowerCase().trim()
  const existing = brand.contentGuidelines
  function additions(key: 'hashtags' | 'contentPillars') {
    const seen = new Set((existing?.[key] ?? []).map(norm))
    return (report?.[key] ?? []).filter((v) => {
      if (seen.has(norm(v))) return false
      seen.add(norm(v))
      return true
    })
  }
  const personas =
    report?.audiences.filter(
      (a, i, all) =>
        !brand.audiences.some((b) => norm(b.name) === norm(a.name)) &&
        all.findIndex((b) => norm(b.name) === norm(a.name)) === i,
    ) ?? []
  function apply() {
    if (!report) return
    const patch: Partial<BrandRequest> = { expectedUpdatedAt: brand.updatedAt }
    if (selected.includes('voice')) patch.voiceGuidelines = report.voiceGuidelines
    if (selected.includes('rules')) patch.contentInstructions = report.contentInstructions
    for (const key of ['hashtags', 'contentPillars'] as const) {
      const values = additions(key).filter((v) => selected.includes(key + v))
      if (values.length) patch[key] = [...(existing?.[key] ?? []), ...values]
    }
    const people = personas.filter((p) => selected.includes('persona' + p.name))
    if (people.length) patch.audiences = [...brand.audiences, ...people]
    review(patch)
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent showCloseButton={!busy} className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Brand intelligence · {brand.name}</DialogTitle>
          <DialogDescription>
            Generate sends this brand’s profile, audience details, guidelines, terminology and brief to
            the selected AI provider. Usage charges may apply.
          </DialogDescription>
        </DialogHeader>
        <fieldset disabled={busy} className="space-y-2 text-xs">
          <label>
            AI connection
            <select
              className={control}
              value={ai?.id ?? ''}
              onChange={(e) => {
                choose(e.target.value)
                setReport(undefined)
                setSelected([])
              }}
            >
              {available.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.provider} / {c.model}
                </option>
              ))}
            </select>
          </label>
          {connections.error ? (
            <p role="alert">{connections.error.message}</p>
          ) : (
            !ai && (
              <p>
                {connections.isPending
                  ? 'Loading connections…'
                  : 'Select an active connection in AI Agents first.'}
              </p>
            )
          )}
          <label className="block">
            <input
              type="checkbox"
              checked={includeKnowledge}
              onChange={(e) => setIncludeKnowledge(e.target.checked)}
            />{' '}
            Include business details, products, services, FAQs and documents marked for AI
          </label>
          <label className="block">
            Optional brief
            <textarea
              className={control}
              rows={2}
              maxLength={1500}
              placeholder="Focus on local customers, seasonal offers or a specific language…"
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
            />
          </label>
          <Button disabled={!ai || busy} onClick={() => void generate()}>
            <Sparkles />
            {busy ? 'Analyzing…' : report ? 'Generate again' : 'Generate analysis'}
          </Button>
        </fieldset>
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        {report && (
          <div className="space-y-3 text-sm">
            <h3 className="font-semibold">Brand analysis</h3>
            <p className="whitespace-pre-wrap">{report.analysis}</p>
            {!!report.missing.length && (
              <>
                <h3 className="font-semibold">Information to clarify</h3>
                <ul className="list-disc pl-5">
                  {report.missing.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </>
            )}
            <h3 className="font-semibold">Choose changes to review</h3>
            <p className="text-xs text-muted-foreground">
              Selected guidelines replace the current text. New personas, pillars and hashtags are
              appended. Verify AI assumptions before saving.
            </p>
            {check('voice', 'Voice guidelines', report.voiceGuidelines, brand.voice?.guidelines)}
            {check(
              'rules',
              'Content instructions',
              report.contentInstructions,
              existing?.additionalInstructions,
            )}
            {personas.map((a) =>
              check(
                'persona' + a.name,
                'Audience · ' + a.name,
                [
                  a.description,
                  'Interests · ' + a.interests.join(', '),
                  'Goals · ' + a.goals.join(', '),
                  'Pain points · ' + a.painPoints.join(', '),
                ].join('\n'),
              ),
            )}
            {(['contentPillars', 'hashtags'] as const).map((k) => (
              <div key={k} className="flex flex-wrap gap-2">
                {additions(k).map((v) =>
                  check(k + v, k === 'hashtags' ? 'Hashtag' : 'Content pillar', v),
                )}
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={close}>
            Cancel
          </Button>
          <Button disabled={busy || !selected.length} onClick={apply}>
            Review selected ({selected.length})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
