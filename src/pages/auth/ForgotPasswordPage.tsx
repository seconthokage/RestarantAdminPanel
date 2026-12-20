import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useT } from '@/hooks/useT'
import { isDemoMode } from '@/services/mode'
import { getSupabase } from '@/services/supabase/client'

function ResetRequest() {
  const { t } = useT()
  const [sent, setSent] = useState(false)
  const schema = useMemo(() => z.object({ email: z.string().trim().min(1, t('auth.v.emailInvalid')).max(160, t('auth.v.emailInvalid')).pipe(z.email(t('auth.v.emailInvalid'))) }), [t])
  const form = useForm<{ email: string }>({ resolver: zodResolver(schema), defaultValues: { email: '' } })
  const { errors, isSubmitting } = form.formState
  const submit = form.handleSubmit(async ({ email }) => {
    // The result is deliberately the same whether or not the account exists (and even if sending failed): no account enumeration.
    await getSupabase().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` }).catch(() => undefined)
    setSent(true)
  })
  if (sent) return <p role="status" className="text-sm text-muted-foreground">{t('auth.forgotSent')}</p>
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <p className="text-sm text-muted-foreground">{t('auth.forgotText')}</p>
      <div className="space-y-1.5">
        <Label htmlFor="forgot-email">{t('auth.email')}</Label>
        <Input id="forgot-email" type="email" inputMode="email" autoComplete="email" aria-invalid={!!errors.email} {...form.register('email')} />
        {errors.email && <p role="alert" className="text-sm text-destructive">{errors.email.message}</p>}
      </div>
      <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? t('auth.forgotSending') : t('auth.forgotSend')}</Button>
    </form>
  )
}

export default function ForgotPasswordPage() {
  const { t } = useT()
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t('auth.forgotTitle')}</h1>
      {isDemoMode ? <p className="text-sm text-muted-foreground">{t('auth.forgotDemo')}</p> : <ResetRequest />}
      <Link to="/login" className="block text-sm font-medium text-primary hover:underline">{t('auth.backToLogin')}</Link>
    </div>
  )
}
