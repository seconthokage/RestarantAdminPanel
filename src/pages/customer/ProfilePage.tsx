import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Section, pageTitle, panel } from '@/features/customer/Bits'
import { Choice } from '@/features/customer/Choice'
import { useDocTitle } from '@/features/customer/hooks'
import { MyOrderRow } from '@/features/customer/MyOrderRow'
import { formatPhone, normalizePhone } from '@/features/customer/phone'
import { useT } from '@/hooks/useT'
import type { Locale } from '@/lib/i18n'
import { useGuestStore } from '@/stores/guest'
import { useMyOrders } from '@/stores/my-orders'

interface Values { name: string; phone: string; address: string }

export default function ProfilePage() {
  const { t, locale, setLocale } = useT()
  useDocTitle(t('c.profile.title'))
  const guest = useGuestStore()
  const orders = useMyOrders((s) => s.orders)
  const [confirm, setConfirm] = useState(false)

  const schema = useMemo(() => z.object({
    name: z.string().max(60), address: z.string().max(200),
    phone: z.string().refine((v) => !v.trim() || !!normalizePhone(v), t('c.checkout.v.phone')),
  }), [t])
  const { register, handleSubmit, setValue, watch, reset, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema), defaultValues: { name: guest.name, phone: formatPhone(guest.phone), address: guest.address },
  })
  const phone = watch('phone')

  const save = handleSubmit((v) => {
    guest.save({ name: v.name.trim(), phone: formatPhone(v.phone), address: v.address.trim() })
    toast.success(t('c.profile.saved'))
  })

  return (
    <div>
      <h1 className={pageTitle}>{t('c.profile.title')}</h1>

      <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:items-start">
      <div className={panel}>
      <Section title={t('c.profile.guest')} className="">
        <p className="-mt-3 text-sm text-muted-foreground">{t('c.profile.guestHint')}</p>
        <form onSubmit={save} noValidate className="mt-4 space-y-4">
          <div className="space-y-1.5"><Label htmlFor="p-name">{t('c.checkout.name')}</Label><Input id="p-name" autoComplete="name" className="h-11 bg-tint" {...register('name')} /></div>
          <div className="space-y-1.5">
            <Label htmlFor="p-phone">{t('c.checkout.phone')}</Label>
            <Input id="p-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" aria-invalid={!!errors.phone} className="h-11 bg-tint"
              {...register('phone', { onChange: (e) => setValue('phone', formatPhone(e.target.value)) })} value={phone} />
            {errors.phone && <p role="alert" className="text-sm text-destructive">{errors.phone.message}</p>}
          </div>
          <div className="space-y-1.5"><Label htmlFor="p-address">{t('c.checkout.address')}</Label><Input id="p-address" autoComplete="street-address" className="h-11 bg-tint" {...register('address')} /></div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" className="h-11 rounded-full px-6 text-base">{t('c.profile.saveBtn')}</Button>
            <Button type="button" variant="outline" className="h-11 rounded-full px-5 text-base" onClick={() => setConfirm(true)}>{t('c.profile.deleteBtn')}</Button>
          </div>
        </form>
      </Section>

      </div>

      <div className="space-y-10">
      <Section title={t('c.profile.myOrders')} className="">
        {orders.length === 0 ? <p className="py-4 text-muted-foreground">{t('c.profile.noOrders')}</p> : <ul className="space-y-2">{orders.slice(0, 20).map((o) => <MyOrderRow key={o.orderId} order={o} />)}</ul>}
      </Section>

      <Section title={t('c.profile.settings')} className="">
        <fieldset className="mt-3">
          <legend className="mb-2 font-semibold">{t('c.profile.language')}</legend>
          <div className="grid max-w-sm grid-cols-2 gap-2">
            {(['uz', 'ru'] as Locale[]).map((l) => (
              <Choice key={l} name="locale" value={l} checked={locale === l} onChange={() => setLocale(l)}>{t(`c.langName.${l}`)}</Choice>
            ))}
          </div>
        </fieldset>
      </Section>
      </div>
      </div>

      <ConfirmDialog open={confirm} onOpenChange={setConfirm} destructive title={t('c.profile.deleteTitle')} description={t('c.profile.deleteText')} confirmLabel={t('c.profile.deleteBtn')}
        onConfirm={() => { guest.clear(); useMyOrders.getState().clear(); reset({ name: '', phone: '', address: '' }); toast.success(t('c.profile.deleted')) }} />
    </div>
  )
}
