import { useCallback, useMemo } from 'react'
import { formatDate, formatNumber } from '@/lib/format'
import { translate, type TKey } from '@/lib/i18n'
import { useLocaleStore } from '@/stores/locale'

export function useT() {
  const locale = useLocaleStore((s) => s.locale)
  const setLocale = useLocaleStore((s) => s.setLocale)
  const t = useCallback(
    (key: TKey, vars?: Record<string, string | number>) => translate(locale, key, vars),
    [locale],
  )
  const fmt = useMemo(() => {
    const suffix = locale === 'uz' ? 'soʻm' : 'сум'
    return {
      formatMoney: (n: number) => `${formatNumber(n)} ${suffix}`,
      formatNumber,
      formatDate: (iso: string, withTime = false) => formatDate(locale, iso, withTime),
    }
  }, [locale])
  return { t, locale, setLocale, ...fmt }
}
