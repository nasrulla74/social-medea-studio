import { accountingFormat, extractionId } from '@social-medea/shared-types'
import { readReview, counterparty } from './review'
import { readSource } from './source'
import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Sparkles, Send, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'
import type { Choice, Workflow, SourceFile } from '@social-medea/shared-types'
import { Partner } from './Fields'
import { failure, field, kinds, link, pair, request, stack, useOptions, type Inventory } from './api'

type Slot = 'bill' | 'slip'
export function Runner({
  workspace,
  workflow: w,
  inventory,
  setBusy,
}: {
  workspace: string
  workflow: Workflow
  inventory: Inventory
  setBusy: (busy: boolean) => void
}) {
  const c = w.config
  const p = inventory.profiles.find((r) => r.id === c.connectionId)
  const aiId = extractionId(c, inventory.providers)
  const ai = inventory.providers.find((v) => v.id === aiId)
  const { cat, error, loading } = useOptions(workspace, p, c.company)
  const bank = cat?.journals.find((j) => j.id === c.paymentJournal)
  const method = bank && [...bank.inbound, ...bank.outbound].find((m) => m.id === c.method)
  const [partner, setPartner] = useState<Choice | null>(
    c.partner ? { id: c.partner, name: w.partnerName } : null,
  )
  const template =
    c.outputFormat ??
    accountingFormat(c.kind, {
      currency: cat?.currency.name,
      account: w.accountName,
      journal: w.journalName,
      bank: bank?.name,
      method: method?.name,
      partner: w.partnerName,
    })
  const [review, setReview] = useState<string>()
  const [extracted, setExtracted] = useState(false)
  const output = review ?? template
  const hint = counterparty(output)
  const [source, setSource] = useState<Record<Slot, SourceFile | null>>({ bill: null, slip: null })
  const [slot, setSlot] = useState<Slot>('bill')
  const [text, setText] = useState(''),
    [attach, setAttach] = useState({ bill: c.attach, slip: c.attach, text: c.attach })
  const [pay, setPay] = useState(!!c.method)
  const [job, setJob] = useState(''),
    [warning, setWarning] = useState(''),
    [done, setDone] = useState('')
  const lock = useRef(false)
  const fileInput = useRef<HTMLInputElement>(null)
  async function work(label: string, fn: () => Promise<void>) {
    if (lock.current || done) return
    lock.current = true
    setBusy(true)
    setJob(label)
    setWarning('')
    try {
      await fn()
    } catch (e) {
      setWarning(failure(e) + (label === 'Posting…' ? ' Check History before retrying.' : ''))
    } finally {
      lock.current = false
      setBusy(false)
      setJob('')
    }
  }
  function load(file: File, target: Slot) {
    void work('Reading…', async () => {
      const image = await readSource(file)
      const next = { ...source, [target]: image }
      setSource(next)
      if (ai) await extract(next)
    })
  }
  useEffect(() => {
    function paste(event: ClipboardEvent) {
      const data = event.clipboardData
      if (!data || done || lock.current) return
      const image = Array.from(data.files).find((f) => f.type.startsWith('image/'))
      if (image) {
        event.preventDefault()
        load(image, slot)
        return
      }
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      const value = data.getData('text/plain')
      if (value) {
        event.preventDefault()
        setText(value.slice(0, 30000))
      }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  if (!p) return <p>Connection unavailable.</p>
  const identity = { id: w.id, revision: w.revision, connectionRevision: p.revision }
  const current = source[slot]
  const files = [attach.bill && source.bill, attach.slip && source.slip].filter(
    (v): v is SourceFile => !!v,
  )
  const note = attach.text ? text : ''
  function reset() {
    setReview(undefined)
    setExtracted(false)
    setSource({ bill: null, slip: null })
    setText('')
    setSlot('bill')
    setDone('')
    setWarning('')
    setPartner(c.partner ? { id: c.partner, name: w.partnerName } : null)
  }
  const parsed = readReview(output, pay, cat?.currency.name ?? '', cat?.rounding ?? 0.01)
  async function extract(images: typeof source) {
    if (!p) return
    setJob('Extracting…')
    setReview(undefined)
    setPartner(null)
    setExtracted(false)
    const data = await request<{ formatted: string }>(workspace, {
      ...identity,
      op: 'extract',
      ...(c.aiId ? {} : { automaticId: aiId }),
      text,
      ...images,
    })
    if (!data.formatted) throw Error('Update the API to use formatted extraction.')
    setReview(data.formatted)
    setExtracted(true)
    const name = counterparty(data.formatted)
    if (name && name.length <= 120) {
      const rows = await request<Choice[]>(workspace, {
        op: 'partners',
        ...link(p),
        company: c.company,
        query: name,
      })
      const matches = rows.filter((r) => r.name.toLowerCase() === name.toLowerCase())
      if (matches.length === 1 && rows.length < 40) setPartner(matches[0])
    }
  }
  function submit() {
    if (!partner || !cat || !parsed.data) return
    const payload = parsed.data
    void work('Posting…', async () => {
      const result = await request<{ message: string; moveId: number }>(workspace, {
        ...identity,
        op: 'post',
        partner: partner.id,
        ...payload,
        files,
        note,
      })
      setDone('Posted #' + result.moveId + ' · ' + result.message)
    })
  }
  return (
    <form onSubmit={(e) => e.preventDefault()} className={stack}>
      <div className="space-y-1 rounded-md border bg-muted/30 p-2">
        <strong>
          {kinds[c.kind]} · {w.companyName}
        </strong>
        <p>
          {p.name} · {w.journalName}
        </p>
        <p>
          {w.accountName} · {cat?.currency.name}
        </p>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {done ? (
        <>
          <p role="status" className="rounded border p-3">
            {done}
          </p>
          <Button type="button" onClick={reset}>
            Process another document
          </Button>
        </>
      ) : (
        <fieldset className={stack} disabled={!!job}>
          {ai && (
            <p className="text-muted-foreground">
              Adding an image automatically sends both current images and source text to {ai.name} (
              {ai.provider}) · {ai.model}. Extraction replaces review edits. Attachment choices apply
              only to Odoo.
            </p>
          )}
          <div className={pair}>
            {(['bill', 'slip'] as const).map((key) => (
              <Button
                type="button"
                size="sm"
                key={key}
                variant={slot === key ? 'secondary' : 'outline'}
                aria-pressed={slot === key}
                onClick={() => setSlot(key)}
              >
                {key === 'bill' ? 'Bill / invoice' : 'Payment slip'}
                {source[key] ? ' ✓' : ''}
              </Button>
            ))}
          </div>
          <button
            type="button"
            className="flex flex-col items-center gap-1 p-3 border border-dashed rounded-md hover:bg-muted/50"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const file = e.dataTransfer.files[0]
              if (file) load(file, slot)
            }}
            onClick={() => fileInput.current?.click()}
          >
            {current ? (
              <img
                className="max-h-56 object-contain"
                alt={current.name}
                src={'data:' + current.mime + ';base64,' + current.data}
              />
            ) : (
              <ImagePlus size={22} />
            )}
            <span className="font-medium">Paste with Ctrl+V, drop or choose an image</span>
            <span className="text-muted-foreground">PNG or JPEG · up to 5 MiB</span>
          </button>
          <input
            hidden
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) load(file, slot)
              e.target.value = ''
            }}
          />
          {(['bill', 'slip'] as const).map(
            (k) =>
              source[k] && (
                <div key={k} className="flex items-center justify-between">
                  <label className="truncate">
                    <input
                      type="checkbox"
                      checked={attach[k]}
                      onChange={(e) => setAttach({ ...attach, [k]: e.target.checked })}
                    />{' '}
                    Attach {k} · {source[k]?.name}
                  </label>
                  <IconButton
                    icon={X}
                    label={'Remove ' + k}
                    onClick={() => setSource({ ...source, [k]: null })}
                  />
                </div>
              ),
          )}
          <textarea
            className={field + ' h-16 py-2'}
            aria-label="Source text"
            placeholder="Paste bill or receipt text"
            maxLength={30000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {text && (
            <label>
              <input
                type="checkbox"
                checked={attach.text}
                onChange={(e) => setAttach({ ...attach, text: e.target.checked })}
              />{' '}
              Attach source text
            </label>
          )}
          {ai ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!source.bill && !source.slip && !text.trim()}
                onClick={() => void work('Extracting…', () => extract(source))}
              >
                <Sparkles />
                {job === 'Extracting…' ? job : extracted ? 'Extract again' : 'Extract details'}
              </Button>
            </>
          ) : (
            <p>
              {aiId
                ? 'Saved AI connection unavailable.'
                : c.manualExtraction
                  ? 'Manual entry.'
                  : 'Automatic extraction needs one active OpenAI connection named openai-key.'}{' '}
              Select an AI connection in Configuration to extract receipts.
            </p>
          )}
          <div className="flex items-center justify-between border-t pt-2">
            <strong>Extracted data</strong>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() =>
                void navigator.clipboard
                  .writeText(output)
                  .catch(() => setWarning('Select the text and press Ctrl+C.'))
              }
            >
              Copy
            </Button>
          </div>
          <textarea
            aria-label="Extracted data"
            spellCheck={false}
            rows={21}
            maxLength={20000}
            className="rounded-md border bg-background p-2 font-mono text-xs leading-relaxed"
            value={output}
            onChange={(e) => {
              if (counterparty(e.target.value) !== hint) setPartner(null)
              setReview(e.target.value)
              setWarning('')
            }}
          />
          {job ? (
            <p role="status">{job}</p>
          ) : (
            <p role="status" className={parsed.error ? 'text-muted-foreground' : 'text-emerald-600'}>
              {parsed.error ||
                (!partner
                  ? 'Confirm the Odoo partner.'
                  : 'Required fields present · Verify before posting.')}
            </p>
          )}
          <Partner
            workspace={workspace}
            p={p}
            company={c.company}
            hint={hint}
            selected={partner}
            onChange={(v) => {
              setPartner(v)
              if (v)
                setReview(
                  output.replace(/^(Customer|Vendor):.*$/m, (_, label: string) => label + ': ' + v.name),
                )
            }}
            required
          />
          <p className="text-muted-foreground">
            Use existing Odoo product names or leave Product blank and enter a description. Taxes must be
            None. Account and journal must match Configuration.
          </p>
          {c.method ? (
            <label>
              <input type="checkbox" checked={pay} onChange={(e) => setPay(e.target.checked)} /> Register
              payment · {bank?.name} · {method?.name}
            </label>
          ) : (
            <p>Configure a payment journal and method to post with payment.</p>
          )}
          {warning && (
            <p className="rounded border p-2 break-words text-destructive" role="alert">
              {warning}
            </p>
          )}
          <Button
            type="button"
            onClick={(e) => {
              if (e.currentTarget.form?.reportValidity()) submit()
            }}
            disabled={!cat || loading || !partner || !parsed.data || !!job}
          >
            <Send />
            {pay ? 'Post + payment' : 'Post document'} · {files.length + Number(!!note)} attached
          </Button>
          <button type="button" className="text-muted-foreground hover:underline" onClick={reset}>
            Clear document
          </button>
        </fieldset>
      )}
    </form>
  )
}
