import { readSource } from './source'
import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Sparkles, Send, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'
import type { Choice, Workflow, Review, SourceFile } from '@social-medea/shared-types'
import { Partner } from './Fields'
import { failure, field, kinds, pair, request, stack, useOptions, type Inventory } from './api'

type Slot = 'bill' | 'slip'
const empty: Review = {
  partner: '',
  reference: '',
  date: '',
  due: '',
  description: '',
  currency: '',
  total: '',
  paymentDate: '',
  paymentAmount: '',
}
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
  const ai = inventory.providers.find((v) => v.id === c.aiId)
  const { cat, error, loading } = useOptions(workspace, p, c.company)
  const bank = cat?.journals.find((j) => j.id === c.paymentJournal)
  const method = bank && [...bank.inbound, ...bank.outbound].find((m) => m.id === c.method)
  const [partner, setPartner] = useState<Choice | null>(
    c.partner ? { id: c.partner, name: w.partnerName } : null,
  )
  const [review, setReview] = useState(empty)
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
      setSource((old) => ({ ...old, [target]: image }))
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
    setReview(empty)
    setSource({ bill: null, slip: null })
    setText('')
    setSlot('bill')
    setDone('')
    setWarning('')
    setPartner(c.partner ? { id: c.partner, name: w.partnerName } : null)
  }
  function extract() {
    void work('Extracting…', async () => {
      const data = await request<Review>(workspace, { ...identity, op: 'extract', text, ...source })
      setReview(data)
      setPartner(null)
      setWarning('Review extracted values and confirm the Odoo partner before posting.')
    })
  }
  function submit() {
    if (!partner || !cat) return
    void work('Posting…', async () => {
      const result = await request<{ message: string; moveId: number }>(workspace, {
        ...identity,
        op: 'post',
        partner: partner.id,
        reference: review.reference,
        date: review.date,
        due: review.due || null,
        description: review.description,
        total: Number(review.total),
        currency: review.currency || cat.currency.name,
        files,
        note,
        payment: pay
          ? { date: review.paymentDate, amount: Number(review.paymentAmount || review.total) }
          : null,
      })
      setDone('Posted #' + result.moveId + ' · ' + result.message)
    })
  }
  function input(key: keyof Review, label: string, type = 'text', required = true) {
    return (
      <label>
        {label}
        <input
          className={field}
          type={type}
          required={required}
          maxLength={key === 'description' ? 1000 : 160}
          min={type === 'number' ? '0.000001' : undefined}
          step={type === 'number' ? 'any' : undefined}
          placeholder={key === 'paymentAmount' ? review.total : ''}
          value={review[key]}
          onChange={(e) => setReview({ ...review, [key]: e.target.value })}
        />
      </label>
    )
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
              <p className="text-muted-foreground">
                Extract sends both images and text to {ai.provider} · {ai.model} and replaces review
                fields. Attachment choices only affect Odoo.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!source.bill && !source.slip && !text.trim()}
                onClick={extract}
              >
                <Sparkles />
                Extract details
              </Button>
            </>
          ) : (
            <p>Manual entry · Select an AI connection in Configuration to extract receipts.</p>
          )}
          <h3 className="border-t pt-3 font-medium">Review document</h3>
          {review.partner && <p>Extracted partner · {review.partner}</p>}
          <Partner
            key={review.partner}
            workspace={workspace}
            p={p}
            company={c.company}
            hint={review.partner}
            selected={partner}
            onChange={setPartner}
            required
          />
          <div className={pair}>
            {input('reference', 'Unique reference')}
            {input('total', 'Total · ' + (cat?.currency.name ?? ''), 'number')}
            {input('date', 'Document date', 'date')}
            {input('due', 'Due date (optional)', 'date', false)}
          </div>
          {review.currency && review.currency !== cat?.currency.name && (
            <p role="alert" className="text-destructive">
              Extracted currency {review.currency} differs from {cat?.currency.name}. Posting blocked.
            </p>
          )}
          {input('description', 'Line description')}
          <p className="text-muted-foreground">
            Posts one gross line without a separate tax entry. Use Odoo for tax breakdowns.
          </p>
          {c.method ? (
            <label>
              <input type="checkbox" checked={pay} onChange={(e) => setPay(e.target.checked)} /> Register
              payment · {bank?.name} · {method?.name}
            </label>
          ) : (
            <p>Configure a payment journal and method to post with payment.</p>
          )}
          {pay && (
            <div className={pair}>
              {input('paymentDate', 'Payment date', 'date')}
              {input('paymentAmount', 'Amount (blank = full)', 'number', false)}
            </div>
          )}
          {(warning || job) && (
            <p className="rounded border p-2 break-words" role="alert">
              {job || warning}
            </p>
          )}
          <Button
            type="button"
            onClick={(e) => {
              if (e.currentTarget.form?.reportValidity()) submit()
            }}
            disabled={
              !cat || loading || !partner || (!!review.currency && review.currency !== cat.currency.name)
            }
          >
            <Send />
            {pay ? 'Post with payment' : 'Post document'} · {files.length + Number(!!note)} attached
          </Button>
          <button type="button" className="text-muted-foreground hover:underline" onClick={reset}>
            Clear document
          </button>
        </fieldset>
      )}
    </form>
  )
}
