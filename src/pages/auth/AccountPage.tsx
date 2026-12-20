import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { QueryError } from '@/components/shared/QueryError'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useT } from '@/hooks/useT'
import { getSupabase } from '@/services/supabase/client'

interface Enrollment { id: string; qr: string; secret: string }
const KEY = ['account', 'factors'] as const

/** Supabase mode only (the route is not registered in demo mode). Manages the TOTP factor of the signed-in person. */
export default function AccountPage() {
  const { t } = useT()
  const nav = useNavigate()
  const qc = useQueryClient()
  const sb = getSupabase().auth.mfa
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)

  const factors = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const { data, error } = await sb.listFactors()
      if (error) throw error
      return { verified: data.totp, stale: data.all.filter((f) => f.factor_type === 'totp' && f.status === 'unverified') }
    },
    retry: false,
  })

  const start = useMutation({
    mutationFn: async () => {
      // Half-finished enrollments would clash with a new one: drop them first.
      for (const f of factors.data?.stale ?? []) await sb.unenroll({ factorId: f.id })
      const { data, error } = await sb.enroll({ factorType: 'totp', friendlyName: `NEXORA ${new Date().toISOString().slice(0, 10)}` })
      if (error) throw error
      return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }
    },
    onSuccess: (e) => { setEnrollment(e); setCode(''); setCodeError(false) },
    onError: () => toast.error(t('sa.toast.error')),
  })

  const verifying = useMutation({
    mutationFn: async (v: { id: string; code: string }) => {
      const { error } = await sb.challengeAndVerify({ factorId: v.id, code: v.code })
      if (error) throw error
    },
    onSuccess: async () => { setEnrollment(null); toast.success(t('auth.mfaOn')); await qc.invalidateQueries({ queryKey: KEY }) },
    onError: () => { setCodeError(true); setCode('') },
  })

  const remove = useMutation({
    mutationFn: async (factorId: string) => { const { error } = await sb.unenroll({ factorId }); if (error) throw error },
    onSuccess: async () => { toast.success(t('auth.mfaRemoved')); await qc.invalidateQueries({ queryKey: KEY }) },
    onError: () => toast.error(t('sa.toast.error')),
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!enrollment || !/^\d{6}$/.test(code)) { setCodeError(true); return }
    setCodeError(false)
    verifying.mutate({ id: enrollment.id, code })
  }

  const enabled = (factors.data?.verified.length ?? 0) > 0
  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold"><ShieldCheck className="size-5" aria-hidden />{t('auth.accountTitle')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('auth.accountText')}</p>
      </div>
      {factors.error ? <QueryError error={factors.error} onRetry={() => factors.refetch()} /> : factors.isLoading ? <Skeleton className="h-16 w-full" aria-busy="true" /> : (
        <>
          <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <div className="flex items-center gap-2 text-sm font-medium">{t('auth.mfaTitle')}<Badge variant="outline">{enabled ? t('auth.mfaEnabled') : t('auth.mfaDisabled')}</Badge></div>
            {enabled
              ? <Button type="button" variant="outline" size="sm" onClick={() => setRemoving(factors.data!.verified[0].id)}>{t('auth.mfaRemove')}</Button>
              : !enrollment && <Button type="button" size="sm" disabled={start.isPending} onClick={() => start.mutate()}>{t('auth.mfaEnable')}</Button>}
          </div>
          {enrollment && !enabled && (
            <form onSubmit={submit} className="space-y-4" noValidate>
              <p className="text-sm text-muted-foreground">{t('auth.mfaScan')}</p>
              <img src={enrollment.qr} alt={t('auth.mfaQrAlt')} className="mx-auto size-44 rounded-lg bg-white p-2" />
              <div className="space-y-1.5">
                <Label htmlFor="mfa-secret">{t('auth.mfaSecret')}</Label>
                <Input id="mfa-secret" readOnly value={enrollment.secret} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mfa-verify-code">{t('auth.mfaCode')}</Label>
                <Input id="mfa-verify-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} aria-invalid={codeError}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="tnum text-center text-lg tracking-widest" />
                {codeError && <p role="alert" className="text-sm text-destructive">{t('auth.mfaWrong')}</p>}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button type="submit" disabled={verifying.isPending}>{verifying.isPending ? t('auth.mfaVerifying') : t('auth.mfaActivate')}</Button>
                <Button type="button" variant="outline" disabled={verifying.isPending} onClick={() => setEnrollment(null)}>{t('auth.mfaCancelEnroll')}</Button>
              </div>
            </form>
          )}
        </>
      )}
      <Button type="button" variant="ghost" onClick={() => nav(-1)}>{t('common.back')}</Button>
      <ConfirmDialog
        open={!!removing} onOpenChange={(o) => { if (!o) setRemoving(null) }} destructive
        title={t('auth.mfaRemoveTitle')} description={t('auth.mfaRemoveText')} confirmLabel={t('auth.mfaRemove')}
        onConfirm={() => remove.mutateAsync(removing!)}
      />
    </div>
  )
}
