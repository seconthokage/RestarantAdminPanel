import { ChefHat, Crown, HandPlatter, ShieldCheck, Store, type LucideIcon } from 'lucide-react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { useT } from '@/hooks/useT'
import type { TKey } from '@/lib/i18n'
import { safeNext as safeNextPath } from '@/features/auth/routing'
import { SupabaseLogin } from '@/features/auth/SupabaseLogin'
import { isDemoMode } from '@/services/mode'
import { useSession, type DemoKind } from '@/stores/session'

const choices: { kind: DemoKind; icon: LucideIcon; title: TKey; desc: TKey; to: string }[] = [
  { kind: 'super_admin', icon: Crown, title: 'auth.asSuperAdmin', desc: 'auth.asSuperAdminDesc', to: '/platform' },
  { kind: 'platform_admin_limited', icon: ShieldCheck, title: 'auth.asLimitedAdmin', desc: 'auth.asLimitedAdminDesc', to: '/platform' },
  { kind: 'restaurant_owner', icon: Store, title: 'auth.asOwner', desc: 'auth.asOwnerDesc', to: '/dashboard' },
  { kind: 'waiter', icon: HandPlatter, title: 'auth.asWaiter', desc: 'auth.asWaiterDesc', to: '/dashboard' },
  { kind: 'kitchen_staff', icon: ChefHat, title: 'auth.asKitchen', desc: 'auth.asKitchenDesc', to: '/kitchen' },
]

function DemoLogin() {
  const { t } = useT()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const signInAsDemo = useSession((s) => s.signInAsDemo)
  const suspended = params.get('reason') === 'suspended'
  const next = params.get('next')
  const safeNext = safeNextPath(next)

  const go = (kind: DemoKind, to: string) => {
    signInAsDemo(kind)
    const allowed = safeNext && safeNext.startsWith(to) ? safeNext : to
    nav(allowed, { replace: true })
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t('auth.loginTitle')}</h1>
      {suspended && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{t('auth.suspendedNotice')}</p>}
      <p className="text-sm text-muted-foreground">{t('auth.demoNotice')}</p>
      <div className="flex flex-col gap-2">
        {choices.map((c) => (
          <button key={c.kind} type="button" onClick={() => go(c.kind, c.to)} className="flex items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted"><c.icon className="size-4" aria-hidden /></span>
            <span className="flex flex-col">
              <span className="text-sm font-semibold">{t(c.title)}</span>
              <span className="text-xs text-muted-foreground">{t(c.desc)}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="flex justify-between text-sm text-muted-foreground">
        <Link to="/register" className="hover:text-foreground">{t('auth.noAccount')}</Link>
        <Link to="/forgot-password" className="hover:text-foreground">{t('auth.forgot')}</Link>
      </div>
    </div>
  )
}

// Chosen once at module level: demo = role picker, supabase = real email + password sign-in.
const LoginPage = isDemoMode ? DemoLogin : SupabaseLogin
export default LoginPage
