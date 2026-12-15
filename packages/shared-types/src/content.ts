export const postLimits = {
  Instagram: 2200,
  Facebook: 5000,
  LinkedIn: 3000,
  X: 280,
  Threads: 500,
  TikTok: 2200,
  YouTube: 5000,
}
export type Platform = keyof typeof postLimits
export interface PostCopy {
  caption: string
  hashtags: string
  imagePrompt: string
}
export interface PostInput extends PostCopy {
  brandId: string
  platform: Platform
  brief: string
  day: string | null
  assetId: string | null
}
export interface ContentPost extends PostInput {
  id: string
  revision: number
  status: 'draft' | 'review' | 'approved'
  feedback: string
  approvedAt: string | null
  asset: { id: string; name: string; mime: string; thumbnail: string | null; archived: boolean } | null
}
export const postText = (p: Pick<PostCopy, 'caption' | 'hashtags'>) =>
  [p.caption.trim(), p.hashtags.trim()].filter(Boolean).join('\n\n')

export interface CalendarEntry {
  delivery?: {status:string} | null
  id: string
  postId: string
  revision: number
  brandId: string
  caption: string
  platform: Platform
  status: ContentPost['status']
  day: string
  startsAt: string | null
  zone: string | null
  deadline: string | null
  series: string | null
  blocked: string | null
}
export function shiftDay(day: string, count: number) {
  const d = new Date(day + 'T00:00Z')
  d.setUTCDate(d.getUTCDate() + count)
  return d.toISOString().slice(0, 10)
}
export function localMinute(date: Date, zone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const get = (name: string) => parts.find((p) => p.type === name)?.value
  return get('year') + '-' + get('month') + '-' + get('day') + 'T' + get('hour') + ':' + get('minute')
}
export function queueState(entry: CalendarEntry, now: number) {
  if (entry.delivery) return entry.delivery.status
  if (!entry.startsAt) return 'Planned'
  if (entry.blocked) return 'Blocked'
  if (entry.status !== 'approved')
    return entry.deadline && Date.parse(entry.deadline) <= now ? 'Overdue' : 'Awaiting approval'
  return Date.parse(entry.startsAt) <= now ? 'Due' : 'Queued'
}
