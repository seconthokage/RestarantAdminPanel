import { ShoppingBag } from 'lucide-react'
import { Link } from 'react-router-dom'
import { buttonVariants } from '@/components/ui/button'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import { useCartPricing } from './hooks'

/** Sticky bottom bar: count + total + the one main action. Respects the safe-area inset. */
export function CartBar() {
  const { t, formatMoney } = useT()
  const { count, subtotal, ready } = useCartPricing()
  if (count === 0) return null
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 bg-background shadow-[0_-8px_24px_-12px_rgba(38,60,45,0.25)] pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4">
        <div className="flex min-w-0 items-center gap-2">
          <ShoppingBag className="size-5 shrink-0" aria-hidden />
          <span className="tnum flex min-w-0 flex-col leading-tight sm:flex-row sm:gap-2">
            {ready && <span className="whitespace-nowrap font-semibold">{formatMoney(subtotal)}</span>}
            <span className="whitespace-nowrap text-sm text-muted-foreground sm:text-base">{t('c.cart.barItems', { n: count })}</span>
          </span>
        </div>
        <Link to="/cart" className={cn(buttonVariants(), 'h-11 shrink-0 rounded-full bg-cta px-6 text-base font-semibold text-cta-foreground hover:bg-cta/90')}>
          {t('c.cart.barView')}
        </Link>
      </div>
    </div>
  )
}
