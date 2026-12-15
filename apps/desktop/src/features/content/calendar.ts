import { shiftDay } from '@social-medea/shared-types'
export const views = ['Month', 'Week', 'Day', 'Queue'] as const
export type View = (typeof views)[number]
export function dates(day: string, view: View) {
  const first = view === 'Month' ? day.slice(0, 8) + '01' : day
  const offset = (new Date(first + 'T00:00Z').getUTCDay() + 6) % 7
  const start = view === 'Day' || view === 'Queue' ? first : shiftDay(first, -offset)
  return Array.from(
    { length: view === 'Month' ? 42 : view === 'Week' ? 7 : view === 'Queue' ? 31 : 1 },
    (_, i) => shiftDay(start, i),
  )
}
export function step(day: string, view: View, delta: number) {
  if (view === 'Month') {
    const d = new Date(day + 'T00:00Z')
    d.setUTCMonth(d.getUTCMonth() + delta, 1)
    return d.toISOString().slice(0, 10)
  }
  return shiftDay(day, delta * (view === 'Week' ? 7 : view === 'Queue' ? 31 : 1))
}
