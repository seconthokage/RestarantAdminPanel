import { toast } from 'sonner'
import type { TKey } from '@/lib/i18n'
import { ForbiddenError, RuleError } from '@/services/errors'

type T = (key: TKey) => string

/** Maps service errors to a user-facing message. Forbidden -> permission message; rule codes -> specific messages. */
export function errorMessage(t: T, e: unknown, fallback: TKey = 'sa.toast.error'): string {
  if (e instanceof ForbiddenError) return t('errors.noPermission')
  if (e instanceof RuleError) {
    const key = `sa.adm.err.${e.code}` as TKey
    const okey = `o.err.${e.code}` as TKey
    const msg = t(key) !== key ? t(key) : t(okey)
    return msg === okey ? t(fallback) : msg
  }
  return t(fallback)
}

export const toastError = (t: T, e: unknown, fallback: TKey = 'sa.toast.error') => toast.error(errorMessage(t, e, fallback))
