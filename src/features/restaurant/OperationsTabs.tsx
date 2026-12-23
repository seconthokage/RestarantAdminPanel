import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Panel } from '@/components/shared/Panel'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { deliveryText } from '@/features/customer/RestaurantEntry'
import { useT } from '@/hooks/useT'
import type { TKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { DeliverySettings, NotificationSettings, OpeningHours, Restaurant } from '@/types/db'
import { useUpdateRestaurant } from './hooks'
import { SaveBar, useDirtyReport, type OnDirty } from './SaveBar'
import { deliverySchema, hoursSchema, WEEKDAYS } from './schemas'

interface TabProps { restaurant: Restaurant; canEdit: boolean; onDirty?: OnDirty }

const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))

export function HoursTab({ restaurant: r, canEdit, onDirty }: TabProps) {
  const { t } = useT()
  const update = useUpdateRestaurant()
  const schema = useMemo(() => hoursSchema((c) => t(`r.v.${c}` as TKey)), [t])
  const form = useForm<OpeningHours>({ resolver: zodResolver(schema), defaultValues: r.opening_hours })
  const { errors, isDirty } = form.formState
  useDirtyReport(isDirty, onDirty)
  const submit = form.handleSubmit(async (v) => {
    try { await update.mutateAsync({ opening_hours: v }); form.reset(v) } catch { /* toast shown */ }
  })
  return (
    <form onSubmit={submit} noValidate className="max-w-3xl space-y-4">
      <Panel title={t('r.settings.hours.title')} description={t('dr.settings.hoursHint')} flush>
        <ul className="divide-y border-t">
          {WEEKDAYS.map((d) => {
            const { closed, open, close } = form.watch(d)
            const label = t(`r.settings.hours.days.${d}`)
            const from = minutes(open)
            const to = minutes(close)
            return (
              <li key={d} className={cn('grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[7.5rem_minmax(0,1fr)_8rem] sm:px-5', closed && 'bg-sunken')}>
                <div className="text-sm font-medium">{label}</div>
                <div className="order-last col-span-2 space-y-2 sm:order-none sm:col-span-1">
                  {closed ? <p className="text-sm text-muted-foreground">{t('dr.settings.closedDay')}</p> : (
                    <div className="grid grid-cols-2 gap-3">
                      {(['open', 'close'] as const).map((k) => (
                        <div key={k} className="space-y-1">
                          <Label htmlFor={`h-${d}-${k}`} className="text-caption text-muted-foreground">{t(`r.settings.hours.${k}`)}</Label>
                          <Input id={`h-${d}-${k}`} type="time" disabled={!canEdit} aria-invalid={!!errors[d]?.[k]} aria-label={`${label}: ${t(`r.settings.hours.${k}`)}`} {...form.register(`${d}.${k}`)} />
                          {errors[d]?.[k] && <p className="text-caption text-destructive">{errors[d]?.[k]?.message}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="relative h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                    {!closed && to > from && <span className="absolute inset-y-0 rounded-full bg-accent" style={{ left: `${(from / 1440) * 100}%`, width: `${((to - from) / 1440) * 100}%` }} />}
                  </div>
                </div>
                <Controller control={form.control} name={`${d}.closed`} render={({ field }) => (
                  <label className="flex min-h-11 items-center justify-end gap-2.5 text-label">
                    <span className="whitespace-nowrap">{t('r.settings.hours.closed')}</span>
                    <Switch checked={field.value} disabled={!canEdit} onCheckedChange={(v) => field.onChange(v)} aria-label={`${label}: ${t('r.settings.hours.closed')}`} />
                  </label>
                )} />
              </li>
            )
          })}
        </ul>
      </Panel>
      <SaveBar dirty={isDirty} pending={update.isPending} disabled={!canEdit} onReset={() => form.reset()} />
    </form>
  )
}

export function DeliveryTab({ restaurant: r, canEdit, onDirty }: TabProps) {
  const { t, formatMoney } = useT()
  const update = useUpdateRestaurant()
  const schema = useMemo(() => deliverySchema((c) => t(`r.v.${c}` as TKey)), [t])
  const form = useForm<DeliverySettings>({ resolver: zodResolver(schema), defaultValues: r.delivery })
  const { errors, isDirty } = form.formState
  useDirtyReport(isDirty, onDirty)
  const submit = form.handleSubmit(async (v) => {
    try { await update.mutateAsync({ delivery: v }); form.reset(v) } catch { /* toast shown */ }
  })
  const num = (name: 'fee' | 'min_order' | 'radius_km' | 'eta_minutes', label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`d-${name}`}>{label}</Label>
      <Input id={`d-${name}`} type="number" inputMode="numeric" min={0} disabled={!canEdit} aria-invalid={!!errors[name]} {...form.register(name, { valueAsNumber: true })} />
      {errors[name] && <p className="text-sm text-destructive">{errors[name]?.message}</p>}
    </div>
  )
  const live = form.watch()
  return (
    <form onSubmit={submit} noValidate className="max-w-3xl space-y-4">
      <Panel title={t('r.settings.delivery.title')}>
        <div className="space-y-5">
          <Controller control={form.control} name="enabled" render={({ field }) => (
            <div className="flex items-start justify-between gap-4">
              <div>
                <Label htmlFor="d-enabled">{t('r.settings.delivery.enabled')}</Label>
                <p className="text-sm text-muted-foreground">{t('r.settings.delivery.enabledText')}</p>
              </div>
              <Switch id="d-enabled" checked={field.value} disabled={!canEdit} onCheckedChange={(v) => field.onChange(v)} />
            </div>
          )} />
          <div className="grid gap-4 sm:grid-cols-2">
            {num('fee', t('r.settings.delivery.fee'))}
            {num('min_order', t('r.settings.delivery.minOrder'))}
            {num('radius_km', t('r.settings.delivery.radius'))}
            {num('eta_minutes', t('r.settings.delivery.eta'))}
          </div>
          {Number.isFinite(live.fee) && Number.isFinite(live.min_order) && (
            <div className="rounded-lg border bg-sunken p-3">
              <p className="text-label text-muted-foreground">{t('dr.settings.guestSees')}</p>
              <p className="tnum mt-1 text-sm">{deliveryText(t, live, formatMoney)}</p>
            </div>
          )}
        </div>
      </Panel>
      <SaveBar dirty={isDirty} pending={update.isPending} disabled={!canEdit} onReset={() => form.reset()} />
    </form>
  )
}

export function NotifyTab({ restaurant: r, canEdit, onDirty }: TabProps) {
  const { t } = useT()
  const update = useUpdateRestaurant()
  const form = useForm<NotificationSettings>({ defaultValues: r.notifications })
  const { isDirty } = form.formState
  useDirtyReport(isDirty, onDirty)
  const submit = form.handleSubmit(async (v) => {
    try { await update.mutateAsync({ notifications: v }); form.reset(v) } catch { /* toast shown */ }
  })
  const row = (name: keyof NotificationSettings, label: string, text: string) => (
    <Controller control={form.control} name={name} render={({ field }) => (
      <div className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5">
        <div>
          <Label htmlFor={`n-${name}`}>{label}</Label>
          <p className="text-sm text-muted-foreground">{text}</p>
        </div>
        <Switch id={`n-${name}`} checked={field.value} disabled={!canEdit} onCheckedChange={(v) => field.onChange(v)} />
      </div>
    )} />
  )
  return (
    <form onSubmit={submit} className="max-w-3xl space-y-4">
      <Panel title={t('r.settings.notifications.title')} flush>
        <div className="divide-y border-t">
          {row('order_sound', t('r.settings.notifications.sound'), t('r.settings.notifications.soundText'))}
          {row('email_on_order', t('r.settings.notifications.email'), t('r.settings.notifications.emailText'))}
        </div>
      </Panel>
      <SaveBar dirty={isDirty} pending={update.isPending} disabled={!canEdit} onReset={() => form.reset()} />
    </form>
  )
}
