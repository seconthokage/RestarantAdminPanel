import { Check } from 'lucide-react'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'

export type OnDirty = (dirty: boolean) => void

/** Tells the settings tabs which form holds unsaved edits. */
export function useDirtyReport(dirty: boolean, onDirty?: OnDirty) {
  useEffect(() => { onDirty?.(dirty) }, [dirty, onDirty])
  useEffect(() => () => onDirty?.(false), [onDirty])
}

/** Saved / unsaved state plus the form's actions; follows the screen while there is something to save. */
export function SaveBar({ dirty, pending, disabled, onReset, onSave }: { dirty: boolean; pending: boolean; disabled: boolean; onReset: () => void; onSave?: () => void }) {
  const { t } = useT()
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-popover px-4 py-3', dirty && 'sticky bottom-2 z-10 shadow-lg')}>
      <p role="status" className={cn('flex items-center gap-2 text-label', !dirty && 'text-muted-foreground')}>
        {dirty ? <span className="size-2 shrink-0 rounded-full bg-warning" aria-hidden /> : <Check className="size-4 shrink-0 text-success" aria-hidden />}
        {dirty ? t('dr.settings.unsaved') : t('dr.settings.saved')}
      </p>
      <div className="flex flex-wrap gap-2">
        {dirty && <Button type="button" variant="outline" disabled={pending} onClick={onReset}>{t('r.settings.branding.reset')}</Button>}
        <Button type={onSave ? 'button' : 'submit'} onClick={onSave} disabled={disabled || !dirty || pending}>{pending ? t('sa.saving') : t('sa.save')}</Button>
      </div>
    </div>
  )
}
