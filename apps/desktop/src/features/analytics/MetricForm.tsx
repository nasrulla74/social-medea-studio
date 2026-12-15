import { useState } from 'react'
import {
  engagementFields,
  postLimits,
  type AnalyticsOptions,
  type DailyMetric,
} from '@social-medea/shared-types'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { request } from '@/features/ai/request'
import { cents } from '@/features/campaigns/money'
const field = 'block mt-1 w-full rounded-md border bg-background p-2 text-xs'
type Props = {
  workspace: string
  options: AnalyticsOptions
  initial?: DailyMetric
  brand: string
  campaign: string
  day: string
  close: () => void
  saved: (day: string, brand: string, campaign: string) => void
}
export function MetricForm({ workspace, options, initial, brand, campaign, day, close, saved }: Props) {
  const [brandId, setBrand] = useState(initial?.brandId ?? brand)
  const [campaignId, setCampaign] = useState(initial ? (initial.campaignId ?? '') : campaign)
  const [busy, wait] = useState(false),
    [message, fail] = useState('')
  const c = options.campaigns.find((i) => i.id === campaignId)
  async function submit(form: HTMLFormElement) {
    if (busy) return
    const values = new FormData(form)
    const read = (name: string) => String(values.get(name) ?? '').trim()
    const entryDay = initial?.day ?? read('day')
    wait(true)
    fail('')
    try {
      await request(workspace, 'POST', '/analytics/save', {
        brandId,
        campaignId: campaignId || null,
        day: entryDay,
        platform: initial?.platform ?? read('platform'),
        ...Object.fromEntries(engagementFields.map((k) => [k, Number(read(k))])),
        currency: c?.currency ?? null,
        revenue: c && read('revenue') ? cents(read('revenue')) : null,
        previous: initial ? { id: initial.id, revision: initial.revision } : undefined,
      })
      saved(entryDay, brandId, campaignId)
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Save failed.')
    } finally {
      wait(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) close()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-auto text-xs">
        <DialogHeader>
          <DialogTitle>{initial ? 'Edit daily metrics' : 'Add daily metrics'}</DialogTitle>
          <DialogDescription>
            Enter daily counts for one platform. Keep campaign activity separate from other brand
            activity to avoid double counting.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit(e.currentTarget)
          }}
        >
          <fieldset disabled={busy} className="grid grid-cols-2 gap-3">
            <label className="col-span-2">
              Brand
              <select
                className={field}
                required
                disabled={!!initial}
                value={brandId}
                onChange={(e) => {
                  setBrand(e.target.value)
                  setCampaign('')
                }}
              >
                <option value="">Choose a brand</option>
                {options.brands
                  .filter((b) => !b.archived)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.client} · {b.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="col-span-2">
              Campaign
              <select
                className={field}
                value={campaignId}
                disabled={!!initial}
                onChange={(e) => setCampaign(e.target.value)}
              >
                <option value="">Outside campaigns</option>
                {options.campaigns
                  .filter((i) => i.brandId === brandId && !i.archived)
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Day
              <input
                className={field}
                type="date"
                name="day"
                disabled={!!initial}
                required
                defaultValue={initial?.day ?? day}
              />
            </label>
            <label>
              Platform
              <select
                className={field}
                name="platform"
                disabled={!!initial}
                defaultValue={initial?.platform}
              >
                {Object.keys(postLimits).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            {engagementFields.map((k) => (
              <label key={k} className="capitalize">
                {k}
                <input
                  className={field}
                  type="number"
                  name={k}
                  min={0}
                  max={2000000000}
                  required
                  defaultValue={initial?.[k] ?? 0}
                />
              </label>
            ))}
            {c && (
              <label key={c.id} className="col-span-2">
                Attributed revenue · {c.currency}
                <input
                  className={field}
                  name="revenue"
                  inputMode="decimal"
                  defaultValue={initial?.revenue == null ? '' : (initial.revenue / 100).toFixed(2)}
                  placeholder="Leave blank if unknown"
                />
              </label>
            )}
            {message && (
              <p role="alert" className="col-span-2 text-destructive">
                {message}
              </p>
            )}
            <Button variant="outline" type="button" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">{busy ? 'Saving…' : 'Save metrics'}</Button>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  )
}
