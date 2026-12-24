import { Minus, Plus } from 'lucide-react'
import { useT } from '@/hooks/useT'
import { MAX_QTY } from '@/stores/cart'

const btn = 'flex size-11 items-center justify-center text-foreground hover:bg-muted active:scale-90 disabled:opacity-40 disabled:hover:bg-transparent'

/** value 0..50. Tap targets are 44px. Decrease at 1 removes the line (onChange(0)). */
export function QtyStepper({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const { t } = useT()
  return (
    <div role="group" aria-label={`${t('c.rest.quantity')}: ${label}`} className="pop inline-flex items-center rounded-full border border-primary bg-tint">
      <button type="button" className={`${btn} rounded-l-full`} aria-label={t('c.rest.decrease')} onClick={() => onChange(value - 1)}><Minus className="size-4" aria-hidden /></button>
      <span className="tnum min-w-8 text-center font-semibold" aria-live="polite"><span key={value} className="pop inline-block">{value}</span></span>
      <button type="button" className={`${btn} rounded-r-full`} aria-label={t('c.rest.increase')} disabled={value >= MAX_QTY} onClick={() => onChange(value + 1)}><Plus className="size-4" aria-hidden /></button>
    </div>
  )
}
