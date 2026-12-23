import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { EmptyState } from '@/components/shared/EmptyState'
import { Gate } from '@/components/shared/Gate'
import { PageHeader } from '@/components/shared/PageHeader'
import { QueryError } from '@/components/shared/QueryError'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useNow } from '@/features/orders/hooks'
import { conditionText } from '@/features/promotions/condition'
import { promotionStatus, type PromotionStatus } from '@/features/promotions/policy'
import { PromotionSheet } from '@/features/promotions/PromotionSheet'
import { useDeletePromotion, usePromotions, useRestaurantPerms, useUpdatePromotion } from '@/features/restaurant/hooks'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import type { Promotion } from '@/types/db'

const GROUPS: PromotionStatus[] = ['running', 'scheduled', 'ended', 'off']
const dot: Record<PromotionStatus, string> = { running: 'bg-success', scheduled: 'bg-info', ended: 'bg-muted-foreground', off: 'border border-muted-foreground' }
const GRID = 'grid gap-3 sm:gap-4 md:grid-cols-2 2xl:grid-cols-3'

export default function PromotionsPage() {
  const { t, formatMoney, formatDate } = useT()
  const { can } = useRestaurantPerms()
  const manage = can('promotions.manage')
  const { data, isLoading, error, refetch } = usePromotions()
  const update = useUpdatePromotion(true)
  const del = useDeletePromotion()
  const now = useNow(30_000)
  const [editing, setEditing] = useState<Promotion | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Promotion | null>(null)

  const head = <PageHeader title={t('rnav.promotions')} actions={<Gate allowed={manage}><Button onClick={() => setEditing('new')}><Plus /> {t('r.promo.add')}</Button></Gate>} />
  if (error) return <>{head}<QueryError error={error} onRetry={() => refetch()} /></>
  if (isLoading || !data) return <>{head}<div className={GRID} aria-busy="true">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 rounded-xl" />)}</div></>

  const groups = GROUPS.map((status) => ({ status, items: data.filter((p) => promotionStatus(p, now) === status) }))

  const card = (p: Promotion, status: PromotionStatus, i: number) => {
    const quiet = status === 'ended' || status === 'off'
    return (
      <li key={p.id} className="rise min-w-0" style={{ '--i': i } as React.CSSProperties}>
        <Card className={cn('h-full gap-0 py-0', quiet && 'bg-sunken')}>
          <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
            <div>
              <p className={cn('text-figure-lg', quiet ? 'text-muted-foreground' : 'text-primary-text')}>−{p.discount_percent}%</p>
              <h3 className="mt-2 text-title [overflow-wrap:anywhere]">{p.title}</h3>
              {p.description && <p className="mt-0.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">{p.description}</p>}
            </div>
            <p className="tnum text-sm [overflow-wrap:anywhere]">{conditionText(p, t, formatMoney)}</p>
            <p className="tnum mt-auto text-caption text-muted-foreground">{formatDate(p.starts_at, true)} — {p.ends_at ? formatDate(p.ends_at, true) : t('r.promo.noEnd')}</p>
          </div>
          <div className="flex items-center justify-between gap-2 border-t px-4 py-2 sm:px-5">
            <label className="flex min-h-11 items-center gap-3 text-label">
              <Switch checked={p.is_active} disabled={!manage || update.isPending} aria-label={`${p.title}: ${t('r.promo.active')}`} onCheckedChange={(v) => update.mutate({ id: p.id, patch: { is_active: v } })} />
              <span className={p.is_active ? '' : 'text-muted-foreground'}>{p.is_active ? t('r.promo.active') : t('r.promo.status.off')}</span>
            </label>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" disabled={!manage} aria-label={`${p.title}: ${t('r.edit')}`} onClick={() => setEditing(p)}><Pencil /></Button>
              <Button variant="ghost" size="icon" disabled={!manage} aria-label={`${p.title}: ${t('r.delete')}`} onClick={() => setDeleting(p)}><Trash2 /></Button>
            </div>
          </div>
        </Card>
      </li>
    )
  }

  return (
    <>
      {head}
      {data.length === 0 ? (
        <EmptyState icon={Megaphone} title={t('r.promo.emptyTitle')} description={t('r.promo.emptyText')} action={manage ? <Button onClick={() => setEditing('new')}><Plus /> {t('r.promo.add')}</Button> : undefined} />
      ) : (
        <div className="space-y-8">
          {/* "Running now" stays even when empty: that absence is the answer the owner came for. */}
          {groups.filter((g) => g.status === 'running' || g.items.length > 0).map((g) => (
            <section key={g.status}>
              <h2 className="mb-3 flex items-center gap-2 text-title">
                <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dot[g.status])} />
                {t(`r.promo.status.${g.status}`)}
                <span className="tnum text-label text-muted-foreground">{g.items.length}</span>
              </h2>
              {g.items.length === 0
                ? <p className="rounded-xl border border-dashed px-4 py-5 text-sm text-muted-foreground">{t('dr.promo.noneRunning')}</p>
                : <ul className={GRID}>{g.items.map((p, i) => card(p, g.status, i))}</ul>}
            </section>
          ))}
        </div>
      )}
      <PromotionSheet target={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }} destructive
        title={t('r.promo.deleteTitle', { name: deleting?.title ?? '' })} description={t('r.promo.deleteText')} confirmLabel={t('r.delete')}
        onConfirm={() => del.mutateAsync(deleting!.id)}
      />
    </>
  )
}
