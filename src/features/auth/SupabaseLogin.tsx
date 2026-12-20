import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import { getSupabase } from '@/services/supabase/client'
import { useSession } from '@/stores/session'
import { MfaStep } from './MfaStep'
import { PasswordField } from './PasswordField'
import { loginErrorKind, whereAfterLogin, type LoginErrorKind } from './routing'

interface FV { email: string; password: string }

/** Email + password sign-in against Supabase Auth. Navigation is driven by the session store: once the profile is loaded the person is sent on. */
export function SupabaseLogin() {
  const { t } = useT()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { user, restaurantRole, ready, issue, signOut } = useSession()
  const [error, setError] = useState<LoginErrorKind | null>(null)
  const [resent, setResent] = useState(false)
  const [mfa, setMfa] = useState(false)
  const next = params.get('next')
  const suspended = params.get('reason') === 'suspended' || issue === 'suspended'

  const schema = useMemo(() => z.object({
    email: z.string().trim().min(1, t('auth.v.emailInvalid')).max(160, t('auth.v.emailInvalid')).pipe(z.email(t('auth.v.emailInvalid'))),
    password: z.string().min(1, t('auth.v.passwordRequired')).max(200),
  }), [t])
  const form = useForm<FV>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } })
  const { errors, isSubmitting } = form.formState

  const dest = user ? whereAfterLogin(user.platform_role, restaurantRole, next) : null
  useEffect(() => { if (dest) nav(dest, { replace: true }) }, [dest, nav])

  const submit = form.handleSubmit(async (v) => {
    setError(null)
    setResent(false)
    useSession.setState({ issue: null })
    const sb = getSupabase()
    const { error: err } = await sb.auth.signInWithPassword(v)
    if (err) { setError(loginErrorKind(err)); return }
    const aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel()
    if (aal.data?.nextLevel === 'aal2' && aal.data.currentLevel !== 'aal2') setMfa(true)
  })

  const resend = async () => {
    const { error: err } = await getSupabase().auth.resend({ type: 'signup', email: form.getValues('email').trim() })
    if (err) setError(loginErrorKind(err))
    else { setResent(true); setError('unconfirmed') }
  }

  if (!ready) return <div className="space-y-3" aria-busy="true"><Skeleton className="h-7 w-40" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div>
  if (user && !dest) {
    return (
      <div role="alert" className="space-y-4">
        <h1 className="text-xl font-bold">{t('auth.noRoleTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('auth.noRoleText')}</p>
        <Link to="/register" className={cn(buttonVariants(), 'w-full')}>{t('auth.noRoleRegister')}</Link>
        <Button type="button" variant="outline" className="w-full" onClick={signOut}>{t('common.signOut')}</Button>
      </div>
    )
  }
  if (mfa || issue === 'mfa_required') return <MfaStep />

  const message = error === 'wrong' ? t('auth.wrongCredentials') : error === 'rate' ? t('auth.rateLimited') : error === 'failed' ? t('auth.loginFailed')
    : error === 'unconfirmed' ? (resent ? t('auth.resent') : t('auth.emailNotConfirmed')) : null

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <h1 className="text-xl font-bold">{t('auth.loginTitle')}</h1>
      {suspended && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{t('auth.suspendedNotice')}</p>}
      <div className="space-y-1.5">
        <Label htmlFor="login-email">{t('auth.email')}</Label>
        <Input id="login-email" type="email" inputMode="email" autoComplete="username" aria-invalid={!!errors.email} {...form.register('email')} />
        {errors.email && <p role="alert" className="text-sm text-destructive">{errors.email.message}</p>}
      </div>
      <PasswordField id="login-password" label={t('auth.password')} autoComplete="current-password" error={errors.password?.message} {...form.register('password')} />
      {message && (
        <div role="alert" className={cn('rounded-lg border p-3 text-sm', error === 'unconfirmed' && resent ? 'border-success/40 bg-success/10 text-success' : 'border-destructive/40 bg-destructive/10 text-destructive')}>
          <p>{message}</p>
          {error === 'unconfirmed' && !resent && <Button type="button" variant="outline" size="sm" className="mt-2" onClick={resend}>{t('auth.resend')}</Button>}
        </div>
      )}
      <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? t('auth.signingIn') : t('auth.signIn')}</Button>
      <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
        <Link to="/register" className="hover:text-foreground">{t('auth.noAccount')}</Link>
        <Link to="/forgot-password" className="hover:text-foreground">{t('auth.forgot')}</Link>
      </div>
    </form>
  )
}
