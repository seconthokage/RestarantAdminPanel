import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useT } from '@/hooks/useT'
import { getSupabase } from '@/services/supabase/client'
import { useSession } from '@/stores/session'

/** Second sign-in step: a 6-digit TOTP code. On success Supabase raises the session to aal2 and the session store reloads by itself. */
export function MfaStep() {
  const { t } = useT()
  const signOut = useSession((s) => s.signOut)
  const [factorId, setFactorId] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'none'>('loading')
  const [code, setCode] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    void getSupabase().auth.mfa.listFactors().then(({ data }) => {
      if (!alive) return
      const f = data?.totp[0]
      setFactorId(f?.id ?? null)
      setState(f ? 'ready' : 'none')
    })
    return () => { alive = false }
  }, [])

  const valid = /^\d{6}$/.test(code)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid || !factorId) { setError(true); return }
    setBusy(true)
    setError(false)
    const { error: err } = await getSupabase().auth.mfa.challengeAndVerify({ factorId, code })
    if (err) { setError(true); setCode('') }
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <h1 className="text-xl font-bold">{t('auth.mfaTitle')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('auth.mfaText')}</p>
      </div>
      {state === 'none' && <p role="alert" className="text-sm text-destructive">{t('auth.mfaNoFactor')}</p>}
      <div className="space-y-1.5">
        <Label htmlFor="mfa-code">{t('auth.mfaCode')}</Label>
        <Input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} aria-invalid={error}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="tnum text-center text-lg tracking-widest" />
        {error && <p role="alert" className="text-sm text-destructive">{code.length === 6 || !valid ? t('auth.mfaWrong') : t('auth.v.codeInvalid')}</p>}
      </div>
      <Button type="submit" className="w-full" disabled={busy || state !== 'ready'}>{busy ? t('auth.mfaVerifying') : t('auth.mfaVerify')}</Button>
      <Button type="button" variant="ghost" className="w-full" onClick={signOut}>{t('auth.mfaCancel')}</Button>
    </form>
  )
}
