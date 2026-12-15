import { Publish } from './SocialConnections'
import { useState } from 'react'
import {
  localMinute,
  postText,
  postLimits,
  type Platform,
  type CalendarEntry,
  type ContentPost,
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

const field = 'mt-1 block w-full rounded-md border bg-background px-2 py-1.5'
type Props = {
  workspace: string
  admin: boolean
  post: ContentPost
  entry?: CalendarEntry
  zone: string
  day: string
  label: string
  close: () => void
  openPost: () => void
  saved: (message: string, date?: string) => void
}
export function SlotDialog({
  workspace,
  admin,
  post,
  entry,
  zone,
  day,
  label,
  close,
  openPost,
  saved,
}: Props) {
  const slot = entry?.startsAt ? entry : null
  const [date, change] = useState(day),
    [time, setTime] = useState(
      slot?.startsAt ? localMinute(new Date(slot.startsAt), zone).slice(11) : '10:00',
    )
  const [lead, hours] = useState(
    slot?.deadline && slot.startsAt
      ? (Date.parse(slot.startsAt) - Date.parse(slot.deadline)) / 3600000
      : 24,
  )
  const [repeat, frequency] = useState('once'),
    [count, times] = useState(2)
  const [platforms, choose] = useState<Platform[]>([post.platform])
  const [busy, wait] = useState(false),
    [error, fail] = useState('')
  const total = platforms.length * (repeat === 'once' ? 1 : count)
  async function save(cancel = false) {
    if (busy) return
    if (cancel && !window.confirm('Cancel this occurrence only? The original post will be kept.')) return
    fail('')
    wait(true)
    try {
      const op = cancel ? 'cancel' : slot ? 'move' : 'schedule'
      const timing = { day: date, time, lead, zone }
      const body = slot
        ? { id: slot.id, revision: slot.revision, ...(cancel ? {} : timing) }
        : {
            id: post.id,
            revision: post.revision,
            ...timing,
            platforms,
            repeat,
            count: repeat === 'once' ? 1 : count,
          }
      const result = await request<{ count: number }>(workspace, 'POST', '/calendar/' + op, body)
      saved(
        cancel
          ? 'Occurrence cancelled.'
          : slot
            ? 'Occurrence updated.'
            : result.count + ' scheduled · ' + post.status + '.',
        cancel ? undefined : date,
      )
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Schedule unavailable.')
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
          <DialogTitle>{slot ? 'Scheduled occurrence' : 'Plan publication'}</DialogTitle>
          <DialogDescription>
            {label} · {slot?.platform ?? post.platform} · {post.status}
          </DialogDescription>
        </DialogHeader>
        <p className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-3">
          {postText(post)}
        </p>
        {slot?.startsAt && slot.deadline && (
          <p>
            Scheduled for {localMinute(new Date(slot.startsAt), slot.zone ?? zone).replace('T', ' ')} (
            {slot.zone}). Approval due {localMinute(new Date(slot.deadline), zone).replace('T', ' ')} (
            {zone}).
          </p>
        )}
        {entry?.delivery && (
          <p>
            Meta delivery · {entry.delivery.status}. See Social Connections for history and controls.
          </p>
        )}
        {admin &&
          slot?.startsAt &&
          !entry?.delivery &&
          !busy &&
          localMinute(new Date(slot.startsAt), zone) === date + 'T' + time &&
          slot.deadline &&
          Date.parse(slot.startsAt) - Date.parse(slot.deadline) === lead * 3600000 && (
            <Publish
              workspace={workspace}
              post={post}
              slot={slot}
              done={() => saved('Automatic delivery enabled for this occurrence.')}
            />
          )}
        {entry?.blocked && <p className="text-destructive">{entry.blocked}</p>}
        {admin && !entry?.delivery && (
          <fieldset className="space-y-3" disabled={busy}>
            <div className="grid grid-cols-2 gap-3">
              <label>
                Date
                <input
                  type="date"
                  className={field}
                  value={date}
                  onChange={(e) => change(e.target.value)}
                />
              </label>
              <label>
                Time · {zone}
                <input
                  type="time"
                  className={field}
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </label>
            </div>
            <label className="block">
              Approval deadline · hours before each occurrence (0–720)
              <input
                className={field}
                type="number"
                min={0}
                max={720}
                value={lead}
                onChange={(e) => hours(Number(e.target.value))}
              />
            </label>
            {!slot && (
              <>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(postLimits) as Platform[]).map((p) => (
                    <label key={p} className="flex items-center gap-1 rounded-md border px-2 py-1">
                      <input
                        type="checkbox"
                        checked={platforms.includes(p)}
                        onChange={(e) =>
                          choose(e.target.checked ? [...platforms, p] : platforms.filter((v) => v !== p))
                        }
                      />
                      {p}
                    </label>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label>
                    Repeat
                    <select value={repeat} className={field} onChange={(e) => frequency(e.target.value)}>
                      <option value="once">Once</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </label>
                  {repeat !== 'once' && (
                    <label>
                      Occurrences (2–52)
                      <input
                        type="number"
                        min={2}
                        max={52}
                        className={field}
                        value={count}
                        onChange={(e) => times(Number(e.target.value))}
                      />
                    </label>
                  )}
                </div>
                {repeat === 'monthly' && <p>Short months use their final day.</p>}
              </>
            )}
            <p className="text-muted-foreground">
              All occurrences share the same post and approval. Unapproved posts remain on hold. Enable
              Meta publishing separately on each approved occurrence.
            </p>
          </fieldset>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={busy} onClick={openPost}>
            Open post
          </Button>
          {admin && slot && !entry?.delivery && (
            <Button variant="destructive" size="sm" disabled={busy} onClick={() => void save(true)}>
              Cancel occurrence
            </Button>
          )}
          {admin && !entry?.delivery && (
            <Button
              size="sm"
              className="ml-auto"
              disabled={
                busy ||
                !date ||
                !time ||
                (!slot && (!total || (repeat !== 'once' && (count < 2 || count > 52))))
              }
              onClick={() => void save()}
            >
              {busy ? 'Saving…' : slot ? 'Update occurrence' : 'Schedule ' + total}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
