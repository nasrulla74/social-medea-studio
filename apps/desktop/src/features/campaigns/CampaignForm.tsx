import { useState } from 'react'
import {
  campaignStates,
  postLimits,
  type Platform,
  type CampaignDetail,
  type CampaignInput,
} from '@social-medea/shared-types'
import { Button } from '@/components/ui/button'
import { request } from '@/features/ai/request'
import { cents } from './money'
const control = 'block mt-1 w-full rounded-md bg-background border px-2 py-1.5'
type Props = {
  workspace: string
  brands: { id: string; label: string }[]
  source?: CampaignDetail
  duplicate: boolean
  cancel: () => void
  saved: (id: string) => void
}
export function CampaignForm({ workspace, brands, source: c, duplicate, cancel, saved }: Props) {
  const editing = c && !duplicate
  const [platforms, set] = useState<Platform[]>(c?.platforms ?? ['Instagram'])
  const [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const [dirty, mark] = useState(false)
  async function submit(form: HTMLFormElement) {
    if (busy) return
    const data = new FormData(form)
    const get = (key: string) => String(data.get(key) ?? '').trim()
    wait(true)
    fail('')
    try {
      if (!platforms.length) throw Error('Choose at least one platform.')
      if (get('end') < get('start')) throw Error('End date cannot precede start date.')
      const input: CampaignInput = {
        name: get('name'),
        brandId: editing ? c.brandId : get('brandId'),
        platforms,
        objective: get('objective'),
        brief: get('brief'),
        audience: get('audience'),
        start: get('start'),
        end: get('end'),
        budget: cents(get('budget')),
        currency: get('currency').toUpperCase(),
        metric: get('metric'),
        target: Number(get('target')),
        actual: Number(get('actual')),
        status: get('status') as CampaignInput['status'],
      }
      const result = await request<{ id: string }>(workspace, 'POST', '/campaigns/save', {
        ...input,
        previous: editing ? { id: c.id, revision: c.revision } : undefined,
      })
      saved(result.id)
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Unable to save campaign.')
    } finally {
      wait(false)
    }
  }
  return (
    <form
      className="rounded-lg border p-4 text-xs"
      data-unsaved-post={dirty}
      data-post-busy={busy}
      onChange={() => mark(true)}
      onSubmit={(e) => {
        e.preventDefault()
        void submit(e.currentTarget)
      }}
    >
      <h2 className="mb-3 text-sm font-semibold">
        {editing ? 'Edit campaign' : duplicate ? 'Duplicate campaign' : 'New campaign'}
      </h2>
      <fieldset disabled={busy} className="grid grid-cols-2 gap-3">
        <label className="col-span-2">
          Client and brand
          <select
            name="brandId"
            className={control}
            disabled={!!editing}
            required
            defaultValue={c?.brandId ?? ''}
          >
            <option value="">Choose a brand</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Campaign name
          <input
            className={control}
            required
            maxLength={120}
            name="name"
            defaultValue={duplicate ? c?.name + ' copy' : c?.name}
          />
        </label>
        <label>
          Status
          <select className={control} name="status" defaultValue={editing ? c.status : 'Planning'}>
            {campaignStates.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Start date
          <input type="date" className={control} required name="start" defaultValue={c?.start} />
        </label>
        <label>
          End date
          <input type="date" className={control} required name="end" defaultValue={c?.end} />
        </label>
        <label className="col-span-2">
          Objective
          <input
            required
            maxLength={350}
            name="objective"
            className={control}
            defaultValue={c?.objective}
            placeholder="What should change for this client?"
          />
        </label>
        <label className="col-span-2">
          Target audience
          <input maxLength={350} name="audience" className={control} defaultValue={c?.audience} />
        </label>
        <label className="col-span-2">
          Creative brief
          <textarea rows={3} name="brief" className={control} maxLength={1500} defaultValue={c?.brief} />
        </label>
        <div className="col-span-2 flex flex-wrap gap-2">
          {(Object.keys(postLimits) as Platform[]).map((p) => (
            <label className="flex items-center gap-1 rounded border px-2 py-1" key={p}>
              <input
                type="checkbox"
                checked={platforms.includes(p)}
                onChange={(e) =>
                  set(e.target.checked ? [...platforms, p] : platforms.filter((i) => i !== p))
                }
              />
              {p}
            </label>
          ))}
        </div>
        <label>
          Budget
          <input
            className={control}
            name="budget"
            required
            inputMode="decimal"
            defaultValue={((c?.budget ?? 0) / 100).toFixed(2)}
          />
        </label>
        <label>
          Currency
          <input
            className={control}
            required
            maxLength={3}
            pattern="[a-zA-Z]{3}"
            name="currency"
            defaultValue={c?.currency ?? 'MVR'}
            readOnly={!!editing && (!!c.expenses.length || !!c._count?.metrics)}
          />
        </label>
        <label className="col-span-2">
          Success metric
          <input
            name="metric"
            required
            maxLength={60}
            className={control}
            defaultValue={c?.metric ?? 'Leads'}
          />
        </label>
        <label>
          Target
          <input
            className={control}
            required
            name="target"
            type="number"
            min="0"
            max="2000000000"
            defaultValue={c?.target ?? 0}
          />
        </label>
        <label>
          Actual · manual
          <input
            className={control}
            required
            name="actual"
            type="number"
            min="0"
            max="2000000000"
            defaultValue={editing ? c.actual : 0}
          />
        </label>
        {error && (
          <p className="col-span-2 text-destructive" role="alert">
            {error}
          </p>
        )}
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={cancel}>
            Cancel
          </Button>
          <Button type="submit">{busy ? 'Saving…' : 'Save campaign'}</Button>
        </div>
      </fieldset>
    </form>
  )
}
