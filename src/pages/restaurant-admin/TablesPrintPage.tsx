import { Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'
import { QueryError } from '@/components/shared/QueryError'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useTables } from '@/features/orders/hooks'
import { qrDataUrl, tableUrl } from '@/features/orders/qr'
import { useMyRestaurant } from '@/features/restaurant/hooks'
import { useT } from '@/hooks/useT'

// Only the sheets reach the paper: shell chrome, toasts and the dark theme are switched off.
const PRINT_CSS = `@media print {
  @page { size: A4; margin: 10mm }
  aside, header, nav, [data-sonner-toaster] { display: none !important }
  [class*="lg:pl-"] { padding-left: 0 !important }
  body, .theme-admin { background: #fff !important; color: #000 !important; min-height: 0 !important }
  main { max-width: none !important; padding: 0 !important; animation: none !important }
  main > * { animation: none !important }
  .print-sheet:not(:last-child) { break-after: page }
}`

export default function TablesPrintPage() {
  const { t } = useT()
  const { data, isLoading, error, refetch } = useTables()
  const { data: r } = useMyRestaurant()
  const [qrs, setQrs] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!data || !r) return
    let live = true
    void Promise.all(data.filter((x) => x.is_active).map(async (x) => [x.id, await qrDataUrl(tableUrl(r.slug, x.id), 360)] as const)).then((e) => { if (live) setQrs(Object.fromEntries(e)) })
    return () => { live = false }
  }, [data, r])
  const active = (data ?? []).filter((x) => x.is_active)
  // 2 x 3 cards fill one A4 sheet.
  const sheets = Array.from({ length: Math.ceil(active.length / 6) }, (_, i) => active.slice(i * 6, i * 6 + 6))
  const ready = active.length > 0 && active.every((x) => qrs[x.id])
  const head = (
    <div className="print:hidden">
      <PageHeader title={t('o.tables.printTitle')} description={t('dr.print.hint')} actions={<Button disabled={!ready} onClick={() => window.print()}><Printer /> {t('o.tables.print')}</Button>} />
    </div>
  )
  if (error) return <>{head}<QueryError error={error} onRetry={() => refetch()} /></>
  if (isLoading || !r) return <>{head}<Skeleton className="h-64 w-full" aria-busy="true" /></>
  return (
    <>
      <style>{PRINT_CSS}</style>
      {head}
      {sheets.length === 0 && <EmptyState icon={Printer} title={t('dr.print.none')} />}
      <div className="space-y-4 print:space-y-0">
        {sheets.map((sheet, i) => (
          <ul key={i} className="print-sheet mx-auto grid max-w-[210mm] gap-[4mm] rounded-xl bg-white p-3 text-black sm:grid-cols-2 sm:p-[8mm] print:max-w-none print:grid-cols-2 print:rounded-none print:p-0">
            {sheet.map((x) => (
              <li key={x.id} className="flex h-[88mm] min-w-0 break-inside-avoid flex-col items-center justify-center rounded-lg border border-dashed border-neutral-400 px-3 text-center">
                <div className="line-clamp-2 max-w-full text-base leading-tight font-semibold [overflow-wrap:anywhere]">{r.name}</div>
                {qrs[x.id] ? <img src={qrs[x.id]} alt={t('o.tables.qrAlt', { name: x.name })} className="my-[2mm] size-[46mm]" /> : <Skeleton className="my-[2mm] size-[46mm]" />}
                <div className="line-clamp-1 max-w-full text-2xl leading-tight font-bold [overflow-wrap:anywhere]">{x.name}</div>
                <div className="mt-1 text-xs">{t('o.tables.scanHint')}</div>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </>
  )
}
