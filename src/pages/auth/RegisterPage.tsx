import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { applicationSchema } from '@/features/applications/schemas'
import { useT } from '@/hooks/useT'
import { errorMessage } from '@/lib/errors'
import type { TKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { api } from '@/services'
import type { ApplicationInput } from '@/services/types'

const FIELDS = [
  { name: 'restaurant_name', label: 'auth.appRestaurantName', autoComplete: 'organization' },
  { name: 'owner_name', label: 'auth.appOwnerName', autoComplete: 'name' },
  { name: 'email', label: 'auth.email', autoComplete: 'email', type: 'email' },
  { name: 'phone', label: 'auth.appPhone', autoComplete: 'tel', type: 'tel' },
  { name: 'city', label: 'auth.appCity', autoComplete: 'address-level2' },
  { name: 'address', label: 'auth.appAddress', autoComplete: 'street-address', optional: true },
  { name: 'category', label: 'auth.appCategory', autoComplete: 'off' },
] as const

/** Restaurant application. It creates NO account: after approval the owner receives an invitation link. */
export default function RegisterPage() {
  const { t } = useT()
  const [done, setDone] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const schema = useMemo(() => applicationSchema((c) => t(`auth.v.${c}` as TKey)), [t])
  const form = useForm<ApplicationInput>({ resolver: zodResolver(schema), defaultValues: { restaurant_name: '', owner_name: '', email: '', phone: '+998', city: '', address: '', category: '', message: '' } })
  const { errors, isSubmitting } = form.formState

  const submit = form.handleSubmit(async (v) => {
    setFailure(null)
    try {
      await api.submitApplication(v)
      setDone(v.email)
      form.reset()
    } catch (e) {
      setFailure(errorMessage(t, e))
    }
  })

  if (done) {
    return (
      <div className="space-y-4 text-center" role="status">
        <CheckCircle2 className="mx-auto size-10 text-success" aria-hidden />
        <h1 className="text-xl font-bold">{t('auth.appDoneTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('auth.appDoneText', { email: done })}</p>
        <Button type="button" variant="outline" className="w-full" onClick={() => setDone(null)}>{t('auth.appAnother')}</Button>
        <Link to="/login" className={cn(buttonVariants({ variant: 'ghost' }), 'w-full')}>{t('auth.backToLogin')}</Link>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <h1 className="text-xl font-bold">{t('auth.registerTitle')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('auth.registerIntro')}</p>
      </div>
      <p className="rounded-lg bg-info/10 p-3 text-sm text-info">{t('auth.registerNote')}</p>
      {FIELDS.map((f) => (
        <div key={f.name} className="space-y-1.5">
          <Label htmlFor={`app-${f.name}`}>{t(f.label)}{'optional' in f && <span className="text-muted-foreground"> ({t('auth.optional')})</span>}</Label>
          <Input id={`app-${f.name}`} type={'type' in f ? f.type : 'text'} autoComplete={f.autoComplete} aria-invalid={!!errors[f.name]} {...form.register(f.name)} />
          {errors[f.name] && <p role="alert" className="text-sm text-destructive">{errors[f.name]?.message}</p>}
        </div>
      ))}
      <div className="space-y-1.5">
        <Label htmlFor="app-message">{t('auth.appMessage')} <span className="text-muted-foreground">({t('auth.optional')})</span></Label>
        <Textarea id="app-message" rows={3} aria-invalid={!!errors.message} {...form.register('message')} />
        {errors.message && <p role="alert" className="text-sm text-destructive">{errors.message.message}</p>}
      </div>
      {failure && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{failure}</p>}
      <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? t('auth.appSubmitting') : t('auth.appSubmit')}</Button>
      <Link to="/login" className="block text-sm font-medium text-primary hover:underline">{t('auth.backToLogin')}</Link>
    </form>
  )
}
