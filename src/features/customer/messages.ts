import type { TKey } from '@/lib/i18n'
import { RuleError } from '@/services/errors'
import type { NextOpening } from './hours'

type T = (key: TKey, vars?: Record<string, string | number>) => string

/** Maps an API error to a helpful, customer-facing sentence. */
export function orderErrorMessage(t: T, e: unknown): string {
  if (e instanceof RuleError) {
    const key = `c.err.${e.code}` as TKey
    const msg = t(key)
    if (msg !== key) return msg
  }
  return t('c.err.generic')
}

export function opensText(t: T, next: NextOpening | null): string {
  if (!next) return t('c.status.opensNever')
  if (next.dayOffset === 0) return t('c.status.opensToday', { time: next.time })
  if (next.dayOffset === 1) return t('c.status.opensTomorrow', { time: next.time })
  return t('c.status.opensOn', { day: t(`c.days.${next.weekday}` as TKey), time: next.time })
}
