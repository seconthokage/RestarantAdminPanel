import { ru } from './ru'
import type { Paths } from './types'
import { uz } from './uz'

export type Locale = 'uz' | 'ru'
export type TKey = Paths<typeof uz>
export const dictionaries = { uz, ru } as const

export function translate(locale: Locale, key: TKey, vars?: Record<string, string | number>): string {
  let cur: unknown = dictionaries[locale]
  for (const part of key.split('.')) {
    if (cur && typeof cur === 'object') cur = (cur as Record<string, unknown>)[part]
    else return key
  }
  if (typeof cur !== 'string') return key
  return vars ? cur.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`)) : cur
}
