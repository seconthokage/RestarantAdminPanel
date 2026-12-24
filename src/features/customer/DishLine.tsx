import type { ReactNode } from 'react'
import { useT } from '@/hooks/useT'

interface Props { name: string; description?: string; price: number; imageUrl?: string | null; sub?: ReactNode; children?: ReactNode }

/** One ordered dish: photo, name and price; unit price or description beneath; optional actions. */
export function DishLine({ name, description, price, imageUrl, sub, children }: Props) {
  const { formatMoney } = useT()
  return (
    <li className="flex items-start gap-4 rounded-2xl bg-card p-3 sm:p-4">
      {imageUrl && <img src={imageUrl} alt={name} loading="lazy" width={112} height={112} className="size-20 shrink-0 rounded-xl object-cover sm:size-28" />}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="min-w-0 font-semibold [overflow-wrap:anywhere]">{name}</h3>
          <span className="tnum shrink-0 font-bold text-(--brand-ink,var(--primary))">{formatMoney(price)}</span>
        </div>
        {sub}
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        {children && <div className="mt-2 flex flex-wrap items-center justify-end gap-2">{children}</div>}
      </div>
    </li>
  )
}
