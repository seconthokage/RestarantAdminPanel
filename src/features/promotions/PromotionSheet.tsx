import { useForm } from 'react-hook-form'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useCreatePromotion, useUpdatePromotion } from '@/features/restaurant/hooks'
import { useT } from '@/hooks/useT'
import type { TKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { Promotion } from '@/types/db'
import { conditionText } from './condition'
import { promotionStatus } from './policy'
import { promotionSchema } from './schemas'

type FV = { title: string; description: string; discount_percent: number; min_order: number; order_type: Promotion['order_type']; starts_at: string; ends_at: string; is_active: boolean }

const pad = (n: number) => String(n).padStart(2, '0')
/** ISO -> value for <input type="datetime-local"> in the browser's local time. */
const toLocal = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` }
const toIso = (local: string) => (local ? new Date(local).toISOString() : '')

function PromotionForm({ promotion, onClose }: { promotion: Promotion | null; onClose: () => void }) {
  const { t, formatMoney, formatDate } = useT()
  const create = useCreatePromotion()
  const update = useUpdatePromotion()
  const form = useForm<FV>({
    defaultValues: {
      title: promotion?.title ?? '', description: promotion?.description ?? '', discount_percent: promotion?.discount_percent ?? 10, min_order: promotion?.min_order ?? 0,
      order_type: promotion?.order_type ?? 'all', starts_at: toLocal(promotion?.starts_at ?? new Date().toISOString()), ends_at: promotion?.ends_at ? toLocal(promotion.ends_at) : '',
      is_active: promotion?.is_active ?? true,
    },
  })
  const { errors } = form.formState
  const pending = create.isPending || update.isPending

  const live = form.watch()
  const condition = conditionText(live, t, formatMoney)
  const starts = toIso(live.starts_at)
  const ends = toIso(live.ends_at)
  const periodOk = !!starts && (!ends || ends > starts)

  // Validated with the same schema the service uses; errors are mapped back onto the fields.
  const submit = form.handleSubmit(async (v) => {
    const parsed = promotionSchema((c) => t(`r.v.${c}` as TKey)).safeParse({ ...v, starts_at: toIso(v.starts_at), ends_at: v.ends_at ? toIso(v.ends_at) : null })
    if (!parsed.success) {
      for (const i of parsed.error.issues) form.setError(i.path[0] as keyof FV, { message: i.message })
      return
    }
    try {
      if (promotion) await update.mutateAsync({ id: promotion.id, patch: parsed.data })
      else await create.mutateAsync(parsed.data)
      onClose()
    } catch { /* toast shown by the mutation */ }
  })
  const err = (k: keyof FV) => errors[k] && <p className="text-sm text-destructive" role="alert">{errors[k]?.message}</p>

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto px-4">
        <div className="space-y-1.5">
          <Label htmlFor="pm-title">{t('r.promo.title')}</Label>
          <Input id="pm-title" autoComplete="off" aria-invalid={!!errors.title} {...form.register('title')} />
          {err('title')}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pm-desc">{t('r.promo.description')}</Label>
          <Textarea id="pm-desc" rows={2} aria-invalid={!!errors.description} {...form.register('description')} />
          {err('description')}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pm-pct">{t('r.promo.percent')}</Label>
            <Input id="pm-pct" type="number" inputMode="numeric" min={1} max={90} step={1} aria-invalid={!!errors.discount_percent} {...form.register('discount_percent', { valueAsNumber: true })} />
            {err('discount_percent')}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pm-min">{t('r.promo.minOrder')}</Label>
            <Input id="pm-min" type="number" inputMode="numeric" min={0} step={1000} aria-invalid={!!errors.min_order} {...form.register('min_order', { valueAsNumber: true })} />
            {err('min_order')}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>{t('r.promo.type')}</Label>
          <FilterSelect className="w-full" label={t('r.promo.type')} value={form.watch('order_type')} onChange={(v) => form.setValue('order_type', v as Promotion['order_type'])}
            options={[{ value: 'all', label: t('r.promo.typeAll') }, { value: 'dine_in', label: t('r.promo.typeDineIn') }, { value: 'delivery', label: t('r.promo.typeDelivery') }]} />
          {err('order_type')}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pm-start">{t('r.promo.startsAt')}</Label>
            <Input id="pm-start" type="datetime-local" aria-invalid={!!errors.starts_at} {...form.register('starts_at')} />
            {err('starts_at')}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pm-end">{t('r.promo.endsAt')}</Label>
            <Input id="pm-end" type="datetime-local" aria-invalid={!!errors.ends_at} {...form.register('ends_at')} />
            <p className="text-xs text-muted-foreground">{t('r.promo.endsHint')}</p>
            {err('ends_at')}
          </div>
        </div>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="pm-active">{t('r.promo.active')}</Label>
          <Switch id="pm-active" checked={form.watch('is_active')} onCheckedChange={(v) => form.setValue('is_active', v)} />
        </div>
      </div>
      <div className="mx-4 rounded-lg border bg-sunken p-3" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-x-3 text-label text-muted-foreground">
          <span>{t('dr.promo.previewTitle')}</span>
          {periodOk && <span>{t(`r.promo.status.${promotionStatus({ is_active: live.is_active, starts_at: starts, ends_at: ends || null })}`)}</span>}
        </div>
        <p className={cn('tnum mt-1 text-sm [overflow-wrap:anywhere]', !condition && 'text-muted-foreground')}>{condition ?? t('dr.promo.previewEmpty')}</p>
        {periodOk && <p className="tnum mt-1 text-caption text-muted-foreground">{formatDate(starts, true)} — {ends ? formatDate(ends, true) : t('r.promo.noEnd')}</p>}
      </div>
      <SheetFooter className="pt-3">
        <Button type="submit" disabled={pending}>{pending ? t('sa.saving') : t('sa.save')}</Button>
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>{t('common.cancel')}</Button>
      </SheetFooter>
    </form>
  )
}

/** target: null = closed, 'new' = create, Promotion = edit. */
export function PromotionSheet({ target, onClose }: { target: Promotion | 'new' | null; onClose: () => void }) {
  const { t } = useT()
  const promotion = target && target !== 'new' ? target : null
  return (
    <Sheet open={!!target} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader><SheetTitle>{promotion ? t('r.promo.editTitle') : t('r.promo.createTitle')}</SheetTitle></SheetHeader>
        {target && <PromotionForm key={promotion?.id ?? 'new'} promotion={promotion} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  )
}
