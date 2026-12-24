import type { Restaurant, Weekday } from '@/types/db'

const WEEKDAYS: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
/** Uzbekistan has no DST: UTC+5 (same rule as the service layer). */
const TZ_OFFSET_MS = 5 * 3_600_000
const mins = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5))

/** Today's weekday in the restaurant's timezone. */
export const weekdayAt = (now = Date.now()): Weekday => WEEKDAYS[new Date(now + TZ_OFFSET_MS).getUTCDay()]

export interface NextOpening { dayOffset: number; weekday: Weekday; time: string }

/** Next time the restaurant opens: today (if it has not opened yet), tomorrow or a later weekday. null if it never opens. */
export function nextOpening(hours: Restaurant['opening_hours'], now = Date.now()): NextOpening | null {
  const local = new Date(now + TZ_OFFSET_MS)
  const cur = local.getUTCHours() * 60 + local.getUTCMinutes()
  for (let offset = 0; offset <= 7; offset++) {
    const weekday = WEEKDAYS[(local.getUTCDay() + offset) % 7]
    const h = hours[weekday]
    if (!h || h.closed) continue
    if (offset === 0 && cur >= mins(h.open)) continue
    return { dayOffset: offset, weekday, time: h.open }
  }
  return null
}
