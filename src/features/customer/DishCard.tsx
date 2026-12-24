import type { ReactNode } from 'react'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'

interface Props { name: string; description?: string; price: number; imageUrl?: string | null; sub?: ReactNode; children?: ReactNode; index?: number; compact?: boolean }

/** Menu card: the photo leads. `compact` packs two per row on phones. Without a photo: a plain text card, no placeholder block. */
export function DishCard({ name, description, price, imageUrl, sub, children, index = 0, compact }: Props) {
  const { formatMoney } = useT()
  return (
    <li className="rise group flex flex-col overflow-hidden rounded-2xl bg-card ring-1 ring-transparent transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_22px_34px_-18px_rgba(0,0,0,0.75)] has-[[role=group]]:ring-primary" style={{ '--i': index } as React.CSSProperties}>
      {imageUrl && (
        <div className={cn('overflow-hidden', compact ? 'aspect-square sm:aspect-[4/3]' : 'aspect-[16/10] sm:aspect-[4/3]')}>
          <img src={imageUrl} alt={name} loading="lazy" width={800} height={600} className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:group-hover:scale-100" />
        </div>
      )}
      <div className={cn('flex min-w-0 flex-1 flex-col gap-1.5', compact ? 'p-3 sm:p-4' : 'p-4')}>
        <h3 className={cn('font-semibold leading-snug [overflow-wrap:anywhere]', compact ? 'text-base' : 'text-lg')}>{name}</h3>
        {sub}
        {description && <p className={cn('line-clamp-2 text-sm text-muted-foreground', compact && 'max-sm:hidden')}>{description}</p>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-2">
          <span className="tnum whitespace-nowrap text-lg font-bold text-(--brand-ink,var(--primary))">{formatMoney(price)}</span>
          {children && <div className="ml-auto flex shrink-0 items-center gap-2">{children}</div>}
        </div>
      </div>
    </li>
  )
}
