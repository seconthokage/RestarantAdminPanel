import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { isStrongPassword, passwordStrength } from '@/features/administrators/schemas'
import { PasswordField } from '@/features/auth/PasswordField'
import { useT } from '@/hooks/useT'
import type { TKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { isDemoMode } from '@/services/mode'
import { getSupabase } from '@/services/supabase/client'

interface FV { password: string; confirm: string }

function NewPassword() {
  const { t } = useT()
  // The recovery link signs the person in (supabase-js reads it from the URL); no session = the link is expired or already used.
  const [state, setState] = useState<'checking' | 'ready' | 'expired' | 'done'>('checking')
  const [failure, setFailure] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void getSupabase().auth.getSession().then(({ data }) => { if (alive) setState(data.session ? 'ready' : 'expired') })
    return () => { alive = false }
  }, [])

  const schema = useMemo(() => z.object({
    password: z.string().max(128, t('sa.adm.v.passwordWeak')).refine(isStrongPassword, t('sa.adm.v.passwordWeak')),
    confirm: z.string(),
  }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: t('sa.adm.v.passwordMismatch') }), [t])
  const form = useForm<FV>({ resolver: zodResolver(schema), defaultValues: { password: '', confirm: '' } })
  const { errors, isSubmitting } = form.formState
  const strength = passwordStrength(form.watch('password'))

  const submit = form.handleSubmit(async (v) => {
    setFailure(null)
    const sb = getSupabase()
    const { error } = await sb.auth.updateUser({ password: v.password })
    if (error) {
      if (error.code === 'session_not_found' || error.code === 'not_authenticated' || error.status === 401) setState('expired')
      else setFailure(error.code === 'weak_password' ? t('sa.adm.v.passwordWeak') : t('auth.resetFailed'))
      return
    }
    await sb.auth.signOut() // sign in again with the new password
    setState('done')
  })

  if (state === 'checking') return <div className="space-y-3" aria-busy="true"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div>
  if (state === 'expired') {
    return (
      <div role="alert" className="space-y-4">
        <h2 className="font-semibold">{t('auth.resetExpiredTitle')}</h2>
        <p className="text-sm text-muted-foreground">{t('auth.resetExpired')}</p>
        <Link to="/forgot-password" className={cn(buttonVariants(), 'w-full')}>{t('auth.resetRequestNew')}</Link>
      </div>
    )
  }
  if (state === 'done') {
    return (
      <div role="status" className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto size-10 text-success" aria-hidden />
        <h2 className="font-semibold">{t('auth.resetDone')}</h2>
        <p className="text-sm text-muted-foreground">{t('auth.resetDoneText')}</p>
        <Link to="/login" className={cn(buttonVariants(), 'w-full')}>{t('sa.adm.goLogin')}</Link>
      </div>
    )
  }
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <PasswordField id="reset-pass" label={t('auth.newPassword')} autoComplete="new-password" error={errors.password?.message} {...form.register('password')} />
      <p className={cn('text-xs', strength >= 2 ? 'text-success' : 'text-muted-foreground')}>{t(`sa.adm.strength${strength}` as TKey)}</p>
      <PasswordField id="reset-confirm" label={t('auth.confirmPassword')} autoComplete="new-password" error={errors.confirm?.message} {...form.register('confirm')} />
      {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
      <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? t('auth.resetSubmitting') : t('auth.resetSubmit')}</Button>
    </form>
  )
}

export default function ResetPasswordPage() {
  const { t } = useT()
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t('auth.resetTitle')}</h1>
      {isDemoMode ? <p className="text-sm text-muted-foreground">{t('auth.forgotDemo')}</p> : <NewPassword />}
      <Link to="/login" className="block text-sm font-medium text-primary hover:underline">{t('auth.backToLogin')}</Link>
    </div>
  )
}
