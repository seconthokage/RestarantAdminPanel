import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Eye, EyeOff, Mail, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm, type Resolver } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { acceptSchema, passwordStrength } from '@/features/administrators/schemas'
import { reloadSession } from '@/features/auth/init'
import { useT } from '@/hooks/useT'
import { toastError } from '@/lib/errors'
import type { TKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { api } from '@/services'
import { isDemoMode } from '@/services/mode'
import { InvitationInvalid } from '@/services/errors'
import type { InvitationView } from '@/services/types'

interface FV { fullName: string; password: string; confirm: string }

function AcceptForm({ token, invite, onDone }: { token: string; invite: InvitationView; onDone: (r: 'accepted' | 'confirm_email') => void }) {
  const { t, formatDate } = useT()
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const schema = useMemo(() => acceptSchema((c) => t(`sa.adm.v.${c}` as TKey)).omit({ token: true }).extend({ confirm: z.string() })
    .refine((v) => v.password === v.confirm, { path: ['confirm'], message: t('sa.adm.v.passwordMismatch') }), [t])
  const form = useForm<FV>({ resolver: zodResolver(schema) as unknown as Resolver<FV>, defaultValues: { fullName: '', password: '', confirm: '' } })
  const { errors } = form.formState
  const strength = passwordStrength(form.watch('password'))

  const submit = form.handleSubmit(async (v) => {
    setBusy(true)
    try {
      const result = await api.acceptInvitation({ token, fullName: v.fullName, password: v.password })
      if (result === 'accepted') await reloadSession()
      onDone(result)
    } catch (e) {
      toastError(t, e)
    } finally {
      setBusy(false)
    }
  })

  const info = [
    [t('sa.adm.invEmail'), invite.email],
    [t('sa.adm.invRole'), t(`roles.${invite.role}`)],
    ...(invite.restaurant_name ? [[t('sa.adm.invRestaurant'), invite.restaurant_name]] : []),
    [t('sa.adm.invExpires'), formatDate(invite.expires_at, true)],
  ]
  const type = show ? 'text' : 'password'
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <h1 className="text-xl font-bold">{t('sa.adm.invTitle')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('sa.adm.invIntro')}</p>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border p-3 text-sm">
        {info.map(([k, v]) => (<div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words font-medium tnum">{v}</dd></div>))}
      </dl>
      <div className="space-y-1.5">
        <Label htmlFor="inv-name">{t('sa.adm.invFullName')}</Label>
        <Input id="inv-name" autoComplete="name" aria-invalid={!!errors.fullName} {...form.register('fullName')} />
        {errors.fullName && <p className="text-sm text-destructive">{errors.fullName.message}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="inv-pass">{t('sa.adm.invPassword')}</Label>
        <div className="flex gap-2">
          <Input id="inv-pass" type={type} autoComplete="new-password" aria-invalid={!!errors.password} aria-describedby="inv-strength" {...form.register('password')} />
          <Button type="button" variant="outline" size="icon" aria-label={show ? t('sa.adm.invHide') : t('sa.adm.invShow')} aria-pressed={show} onClick={() => setShow((s) => !s)}>
            {show ? <EyeOff /> : <Eye />}
          </Button>
        </div>
        <p id="inv-strength" className={cn('text-xs', strength >= 2 ? 'text-success' : 'text-muted-foreground')}>{t(`sa.adm.strength${strength}` as TKey)}</p>
        {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="inv-confirm">{t('sa.adm.invConfirm')}</Label>
        <Input id="inv-confirm" type={type} autoComplete="new-password" aria-invalid={!!errors.confirm} {...form.register('confirm')} />
        {errors.confirm && <p className="text-sm text-destructive">{errors.confirm.message}</p>}
      </div>
      {isDemoMode && <p className="text-xs text-muted-foreground">{t('sa.adm.invDemoPassword')}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{busy ? t('sa.adm.invSubmitting') : t('sa.adm.invSubmit')}</Button>
    </form>
  )
}

export default function InvitePage() {
  const { t } = useT()
  const nav = useNavigate()
  const [sp] = useSearchParams()
  // Read the token once, then drop it from the URL so it does not linger in history / screenshots.
  const [token] = useState(() => sp.get('token') ?? '')
  const [accepted, setAccepted] = useState<'accepted' | 'confirm_email' | null>(null)
  useEffect(() => { if (sp.has('token')) nav('/invite', { replace: true }) }, [sp, nav])

  const q = useQuery({
    queryKey: ['invitation', token], queryFn: () => api.getInvitationByToken(token), retry: false, staleTime: Infinity, gcTime: 0, enabled: !!token && !accepted,
  })

  if (accepted === 'confirm_email') {
    return (
      <div role="status" className="space-y-4 text-center">
        <Mail className="mx-auto size-10 text-info" aria-hidden />
        <h1 className="text-xl font-bold">{t('sa.adm.confirmEmailTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('sa.adm.confirmEmailText')}</p>
        <Link to="/login" className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}>{t('auth.backToLogin')}</Link>
      </div>
    )
  }
  if (accepted) {
    return (
      <div className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto size-10 text-success" aria-hidden />
        <h1 className="text-xl font-bold">{t('sa.adm.okTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('sa.adm.okText')}</p>
        <Link to="/login" className={cn(buttonVariants(), 'w-full')}>{t('sa.adm.goLogin')}</Link>
      </div>
    )
  }

  if (!token || q.isError) {
    const reason = !token ? 'not_found' : q.error instanceof InvitationInvalid ? q.error.reason : null
    return (
      <div role="alert" className="space-y-4 text-center">
        <TriangleAlert className="mx-auto size-10 text-destructive" aria-hidden />
        <h1 className="text-xl font-bold">{t('sa.adm.invalidTitle')}</h1>
        <p className="text-sm text-muted-foreground">{reason ? t(`sa.adm.invalid_${reason}` as TKey) : t('common.error')}</p>
        <Link to="/login" className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}>{t('auth.backToLogin')}</Link>
      </div>
    )
  }

  if (q.isLoading || !q.data) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label={t('sa.adm.inviteLoading')}>
        <Skeleton className="h-7 w-48" /><Skeleton className="h-24 w-full" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" />
      </div>
    )
  }

  return <AcceptForm token={token} invite={q.data} onDone={(r) => { if (r === 'accepted') toast.success(t('sa.adm.okTitle')); setAccepted(r) }} />
}
