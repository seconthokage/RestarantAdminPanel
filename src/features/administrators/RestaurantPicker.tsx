import { Check, ChevronsUpDown } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { useDebounce } from '@/hooks/useDebounce'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import { useInvitableRestaurants } from './hooks'

export function RestaurantPicker({ id, value, name, onChange, invalid }: { id: string; value: string | null; name: string; onChange: (id: string, name: string) => void; invalid?: boolean }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const debounced = useDebounce(search, 200)
  const { data, isLoading } = useInvitableRestaurants(debounced, open)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button id={id} type="button" variant="outline" aria-invalid={invalid} className="w-full justify-between font-normal" />}>
        <span className={cn('truncate', !value && 'text-muted-foreground')}>{value ? name : t('sa.adm.restaurantPlaceholder')}</span>
        <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-64">
        <Input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('sa.adm.restaurantSearch')} aria-label={t('sa.adm.restaurantSearch')} />
        <ul role="listbox" aria-label={t('sa.adm.restaurant')} className="max-h-56 overflow-y-auto">
          {isLoading && <li className="p-1"><Skeleton className="h-8 w-full" /></li>}
          {!isLoading && !data?.length && <li className="px-2 py-3 text-center text-sm text-muted-foreground">{t('sa.adm.restaurantEmpty')}</li>}
          {data?.map((r) => (
            <li key={r.id} role="option" aria-selected={r.id === value}>
              <button type="button" className="flex min-h-9 w-full items-center justify-between rounded-md px-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                onClick={() => { onChange(r.id, r.name); setOpen(false) }}>
                <span className="truncate">{r.name}</span>
                {r.id === value && <Check className="size-4" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
