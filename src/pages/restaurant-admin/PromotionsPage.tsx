import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { EmptyState } from '@/components/shared/EmptyState'
import { Gate } from '@/components/shared/Gate'
import { PageHeader } from '@/components/shared/PageHeader'
import { QueryError } from '@/components/shared/QueryError'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useNow } from '@/features/orders/hooks'
import { promotionStatus, type PromotionStatus } from '@/features/promotions/policy'
import { PromotionSheet } from '@/features/promotions/PromotionSheet'
import { useDeletePromotion, usePromotions, useRestaurantPerms, useUpdatePromotion } from '@/features/restaurant/hooks'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import type { Promotion } from '@/types/db'

const tone: Record<PromotionStatus, string> = {
  running: 'text-success bg-success/10', scheduled: 'text-info bg-info/10', ended: 'text-muted-foreground bg-muted', off: 'text-muted-foreground bg-muted',
}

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
  if (isLoading || !data) return <>{head}<div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div></>

  return (
    <>
      {head}
      {data.length === 0 ? (
        <EmptyState icon={Megaphone} title={t('r.promo.emptyTitle')} description={t('r.promo.emptyText')} action={manage ? <Button onClick={() => setEditing('new')}><Plus /> {t('r.promo.add')}</Button> : undefined} />
      ) : (
        <ul className="space-y-2">
          {data.map((p) => {
            const status = promotionStatus(p, now)
            return (
              <li key={p.id}>
                <Card className="flex-row flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium">{p.title}</span>
                      <Badge variant="outline" className={cn('border-transparent', tone[status])}>{t(`r.promo.status.${status}`)}</Badge>
                    </div>
                    <p className="tnum text-sm text-muted-foreground">
                      −{p.discount_percent}%{p.min_order > 0 && ` · ${t('c.promo.from', { amount: formatMoney(p.min_order) })}`}
                      {p.order_type !== 'all' && ` · ${t(p.order_type === 'delivery' ? 'r.promo.typeDelivery' : 'r.promo.typeDineIn')}`}
                    </p>
                    <p className="tnum text-xs text-muted-foreground">{formatDate(p.starts_at, true)} — {p.ends_at ? formatDate(p.ends_at, true) : t('r.promo.noEnd')}</p>
                  </div>
                  <Switch checked={p.is_active} disabled={!manage || update.isPending} aria-label={`${p.title}: ${t('r.promo.active')}`} onCheckedChange={(v) => update.mutate({ id: p.id, patch: { is_active: v } })} />
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" disabled={!manage} aria-label={`${p.title}: ${t('r.edit')}`} onClick={() => setEditing(p)}><Pencil /></Button>
                    <Button variant="ghost" size="icon" disabled={!manage} aria-label={`${p.title}: ${t('r.delete')}`} onClick={() => setDeleting(p)}><Trash2 /></Button>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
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
