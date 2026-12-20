import type { ReactNode } from 'react'
import { useT } from '@/hooks/useT'

interface Props { name: string; description?: string; price: number; imageUrl?: string | null; sub?: ReactNode; children?: ReactNode }

/** One line of a printed menu: name, dotted leader, price; description beneath; optional image and actions. */
export function DishLine({ name, description, price, imageUrl, sub, children }: Props) {
  const { formatMoney } = useT()
  return (
    <li className="flex gap-4 rounded-2xl bg-card p-4 ring-1 ring-foreground/8">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <h3 className="min-w-0 font-semibold [overflow-wrap:anywhere]">{name}</h3>
          <span aria-hidden className="min-w-2 flex-1" />
          <span className="tnum shrink-0 font-semibold">{formatMoney(price)}</span>
        </div>
        {sub}
        {description ? (
          <div className="mt-1 flex items-start justify-between gap-4">
            <p className="min-w-0 text-sm text-muted-foreground">{description}</p>
            {children && <div className="mt-1 flex shrink-0 items-center gap-2">{children}</div>}
          </div>
        ) : children && <div className="mt-2 flex flex-wrap items-center justify-end gap-2">{children}</div>}
      </div>
      {imageUrl && <img src={imageUrl} alt={name} loading="lazy" width={96} height={96} className="size-20 shrink-0 rounded-xl object-cover sm:size-24" />}
    </li>
  )
}
