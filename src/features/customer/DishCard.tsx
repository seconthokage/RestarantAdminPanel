import type { ReactNode } from 'react'
import { useT } from '@/hooks/useT'

interface Props { name: string; description?: string; price: number; imageUrl?: string | null; sub?: ReactNode; children?: ReactNode; index?: number }

/** Menu card. With a photo: image beside the text on phones, above it from sm. Without one: a text card, no placeholder block. */
export function DishCard({ name, description, price, imageUrl, sub, children, index = 0 }: Props) {
  const { formatMoney } = useT()
  return (
    <li className="rise flex overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/8 sm:flex-col" style={{ '--i': index } as React.CSSProperties}>
      {imageUrl && <img src={imageUrl} alt={name} loading="lazy" width={320} height={240} className="order-2 size-28 shrink-0 self-center rounded-xl object-cover p-0 sm:order-none sm:aspect-[4/3] sm:size-auto sm:w-full sm:self-auto sm:rounded-none" />}
      <div className="flex min-w-0 flex-1 flex-col gap-1 p-4">
        <h3 className="font-semibold leading-snug [overflow-wrap:anywhere]">{name}</h3>
        {sub}
        {description && <p className="line-clamp-2 text-sm text-muted-foreground">{description}</p>}
        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          <span className="tnum font-bold text-(--brand-ink,var(--primary))">{formatMoney(price)}</span>
          {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
        </div>
      </div>
    </li>
  )
}
