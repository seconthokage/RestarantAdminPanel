import { ArrowLeft, PauseCircle, PlayCircle, Store } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { LazyChart } from '@/components/charts/LazyChart'
import { ChartCard } from '@/components/shared/ChartCard'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { MetricStrip } from '@/components/shared/StatCard'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useChartData } from '@/hooks/useChartData'
import { useT } from '@/hooks/useT'
import { useRestaurant } from '@/features/restaurants/hooks'
import { RestaurantAvatar } from '@/features/restaurants/RestaurantAvatar'
import { Gate } from '@/components/shared/Gate'
import { usePermissions } from '@/features/administrators/hooks'
import { StatusDialog, type StatusAction } from '@/features/restaurants/StatusDialog'
import { canReactivate, canSuspend, onColor } from '@/features/restaurants/utils'
import { cn } from '@/lib/utils'
import type { Weekday } from '@/types/db'

const DAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="px-4">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </Card>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 border-b py-2 text-sm last:border-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  )
}

export default function RestaurantDetailPage() {
  const { id = '' } = useParams()
  const { t, formatMoney, formatNumber, formatDate } = useT()
  const { rows, table } = useChartData()
  const { data: r, isLoading, isError, error, refetch } = useRestaurant(id)
  const [action, setAction] = useState<StatusAction>(null)
  const { can } = usePermissions()

  const back = (
    <Link to="/platform/restaurants" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), '-ml-2 mb-3')}>
      <ArrowLeft /> {t('nav.restaurants')}
    </Link>
  )

  if (isError) {
    const missing = error instanceof Error && error.message === 'Restaurant not found'
    return (
      <>
        {back}
        {missing ? (
          <EmptyState icon={Store} title={t('sa.restaurants.notFoundTitle')} description={t('sa.restaurants.notFoundText')}
            action={<Link to="/platform/restaurants" className={buttonVariants({ variant: 'outline' })}>{t('sa.restaurants.backToList')}</Link>} />
        ) : <ErrorState onRetry={() => refetch()} />}
      </>
    )
  }

  if (isLoading || !r) {
    return (
      <div aria-busy="true">
        {back}
        <div className="mb-6 flex items-center gap-3"><Skeleton className="size-12 rounded-lg" /><Skeleton className="h-8 w-64" /></div>
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
        <div className="grid gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56 rounded-xl" />)}</div>
      </div>
    )
  }

  const aov = r.orders30d ? Math.round(r.revenue30d / r.orders30d) : 0
  const sub = r.subscription

  return (
    <>
      {back}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <RestaurantAvatar restaurant={r} className="size-12 text-lg" />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight">{r.name}</h1>
            <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><StatusBadge status={r.status} /><span className="truncate">{r.slug}</span></div>
          </div>
        </div>
        {canSuspend(r) && <Gate allowed={can('restaurants.manage')}><Button variant="outline" onClick={() => setAction({ id: r.id, name: r.name, mode: 'suspend' })}><PauseCircle /> {t('sa.restaurants.suspend')}</Button></Gate>}
        {canReactivate(r) && <Gate allowed={can('restaurants.manage')}><Button variant="outline" onClick={() => setAction({ id: r.id, name: r.name, mode: 'reactivate' })}><PlayCircle /> {t('sa.restaurants.reactivate')}</Button></Gate>}
      </div>

      <div className="mb-4">
        <MetricStrip items={[
          { label: t('sa.restaurants.orders30d'), value: formatNumber(r.orders30d) },
          { label: t('sa.restaurants.gmv30d'), value: formatMoney(r.revenue30d), tone: 'accent' },
          { label: t('sa.restaurants.avgOrder'), value: formatMoney(aov) },
        ]} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <ChartCard title={t('sa.restaurants.orders30dChart')} table={table(r.ordersSeries30d, [t('sa.chart.day'), t('sa.chart.orders')])}>
            <LazyChart kind="bar" data={rows(r.ordersSeries30d)} series={[{ key: 'value', label: t('sa.chart.orders') }]} format={formatNumber} ariaLabel={t('sa.restaurants.orders30dChart')} />
          </ChartCard>
        </div>

        <Section title={t('sa.restaurants.profile')}>
          <dl>
            <Row label={t('sa.restaurants.colOwner')}>{r.owner_name}</Row>
            <Row label={t('sa.restaurants.colCategory')}>{r.category}</Row>
            <Row label={t('sa.restaurants.address')}>{r.address}</Row>
            <Row label={t('sa.restaurants.phone')}><span className="tnum">{r.phone}</span></Row>
            <Row label={t('sa.restaurants.colCreated')}><span className="tnum">{formatDate(r.created_at)}</span></Row>
            <Row label={t('sa.restaurants.social')}>
              {Object.keys(r.social_links).length === 0 ? '—' : Object.entries(r.social_links).map(([k, url]) => (
                <a key={k} href={url} target="_blank" rel="noreferrer" className="block truncate underline underline-offset-4 hover:text-foreground">{k}</a>
              ))}
            </Row>
          </dl>
          <h3 className="mt-3 text-sm font-medium">{t('sa.restaurants.hours')}</h3>
          <dl className="grid grid-cols-2 gap-x-6 text-sm">
            {DAYS.map((d) => {
              const h = r.opening_hours[d]
              return (
                <div key={d} className="flex justify-between border-b py-1.5">
                  <dt className="text-muted-foreground">{t(`sa.weekday.${d}`)}</dt>
                  <dd className="tnum">{h.closed ? t('sa.restaurants.closed') : `${h.open}–${h.close}`}</dd>
                </div>
              )
            })}
          </dl>
        </Section>

        <div className="space-y-4">
          <Section title={t('sa.restaurants.branding')}>
            <div className="overflow-hidden rounded-lg border">
              <div className="h-24 bg-cover bg-center" style={{ background: r.cover_image_url ? `url(${r.cover_image_url}) center/cover` : r.secondary_color }} role="img" aria-label={t('sa.restaurants.cover')} />
              <div className="flex items-center gap-3 p-3">
                <RestaurantAvatar restaurant={r} className="size-12 text-lg" />
                <div className="min-w-0"><div className="truncate font-medium">{r.name}</div><div className="truncate text-xs text-muted-foreground">{r.description}</div></div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {([['sa.restaurants.primaryColor', r.primary_color], ['sa.restaurants.secondaryColor', r.secondary_color]] as const).map(([k, hex]) => (
                <div key={k} className="flex items-center gap-2.5 text-sm">
                  <span className="flex size-9 items-center justify-center rounded-lg border text-xs font-bold" style={{ background: hex, color: onColor(hex) }} aria-hidden>Aa</span>
                  <div><div className="text-muted-foreground">{t(k)}</div><div className="tnum font-mono text-xs uppercase">{hex}</div></div>
                </div>
              ))}
            </div>
          </Section>

          <Section title={t('sa.restaurants.subscription')}>
            <dl>
              <Row label={t('sa.restaurants.colPlan')}>{r.plan_name}</Row>
              <Row label={t('sa.restaurants.colStatus')}>{sub ? <StatusBadge status={sub.status} /> : '—'}</Row>
              <Row label={t('sa.restaurants.periodEnd')}><span className="tnum">{sub ? formatDate(sub.current_period_end) : '—'}</span></Row>
            </dl>
          </Section>
        </div>

        <div className="lg:col-span-2">
          <Section title={t('sa.restaurants.members')}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('sa.users.colName')}</TableHead>
                  <TableHead>{t('sa.users.colRole')}</TableHead>
                  <TableHead>{t('sa.restaurants.colStatus')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {r.members.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell><div className="font-medium">{m.full_name}</div><div className="text-xs text-muted-foreground">{m.email}</div></TableCell>
                    <TableCell>{t(`roles.${m.role}`)}</TableCell>
                    <TableCell><StatusBadge status={m.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>
        </div>
      </div>
      <StatusDialog action={action} onClose={() => setAction(null)} />
    </>
  )
}
