import { Mail, Phone } from 'lucide-react'
import type { ReactNode } from 'react'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { useT } from '@/hooks/useT'
import type { RestaurantApplication } from '@/types/db'
import { AgeLabel } from './AgeLabel'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm [overflow-wrap:anywhere]">{children || '—'}</dd>
    </div>
  )
}

const contactLink = 'flex min-h-11 items-center gap-3 rounded-lg text-sm underline-offset-4 hover:underline [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground'

/** Everything about one application, message first. The title is rendered by the host (pane or sheet). */
export function ApplicationDetail({ application: a }: { application: RestaurantApplication }) {
  const { t, formatDate } = useT()
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <StatusBadge status={a.status} />
        {a.status === 'pending' && <AgeLabel since={a.created_at} />}
      </div>

      {a.rejection_reason && (
        <dl className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
          <Field label={t('sa.applications.rejectionReason')}>{a.rejection_reason}</Field>
        </dl>
      )}

      <section>
        <h3 className="text-label text-muted-foreground">{t('sa.applications.message')}</h3>
        <p className="mt-1.5 max-w-prose rounded-lg bg-sunken p-3 text-sm whitespace-pre-line [overflow-wrap:anywhere]">
          {a.message || <span className="text-muted-foreground">{t('ds.apps.noMessage')}</span>}
        </p>
      </section>

      <section>
        <h3 className="text-label text-muted-foreground">{t('ds.apps.contact')}</h3>
        <p className="mt-1.5 font-medium [overflow-wrap:anywhere]">{a.owner_name}</p>
        <a href={`tel:${a.phone.replace(/[^+\d]/g, '')}`} className={contactLink}><Phone aria-hidden /><span className="tnum min-w-0">{a.phone}</span></a>
        <a href={`mailto:${a.email}`} className={contactLink}><Mail aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{a.email}</span></a>
      </section>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4">
        <Field label={t('sa.applications.city')}>{a.city}</Field>
        <Field label={t('sa.restaurants.colCategory')}>{a.category}</Field>
        <div className="col-span-2"><Field label={t('sa.restaurants.address')}>{a.address}</Field></div>
        <Field label={t('sa.applications.submitted')}><span className="tnum">{formatDate(a.created_at, true)}</span></Field>
        {a.reviewed_at && <Field label={t('sa.applications.reviewed')}><span className="tnum">{formatDate(a.reviewed_at, true)}</span></Field>}
      </dl>
    </div>
  )
}
