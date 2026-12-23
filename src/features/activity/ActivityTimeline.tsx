import { Ban, CircleCheck, Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { useState } from 'react'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import type { ActivityListItem } from '@/services/types'
import { useActionLabel } from './ActivityLabel'

/** Icon and tone follow the verb of the action code, so a risky event is visible while scanning. */
function look(action: string): [LucideIcon, string] {
  if (/deleted|removed|revoked/.test(action)) return [Trash2, 'bg-destructive/10 text-destructive']
  if (/suspended|rejected/.test(action)) return [Ban, 'bg-destructive/10 text-destructive']
  if (/approved|reactivated|accepted/.test(action)) return [CircleCheck, 'bg-success/10 text-success']
  if (/created|invited|uploaded/.test(action)) return [Plus, 'bg-info/10 text-info']
  return [Pencil, 'bg-muted text-muted-foreground']
}

/** Audit log as a day-grouped timeline: who did what, to what, when. */
export function ActivityTimeline({ items, entityLabel, onSelect }: { items: ActivityListItem[]; entityLabel: (a: ActivityListItem) => string; onSelect: (a: ActivityListItem) => void }) {
  const { t, formatDate } = useT()
  const actionLabel = useActionLabel()
  const day = (d: Date) => d.toDateString()
  const [today] = useState(() => new Date())
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  const title = (iso: string) => {
    const k = day(new Date(iso))
    return k === day(today) ? t('sa.notifications.today') : k === day(yesterday) ? t('ds.activity.yesterday') : formatDate(iso)
  }
  const groups: { key: string; rows: ActivityListItem[] }[] = []
  for (const a of items) {
    const key = day(new Date(a.created_at))
    if (groups.at(-1)?.key === key) groups.at(-1)!.rows.push(a)
    else groups.push({ key, rows: [a] })
  }

  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <section key={g.key}>
          <h2 className="mb-2 text-label text-muted-foreground">{title(g.rows[0].created_at)}</h2>
          <Card className="gap-0 py-0">
            <ul className="divide-y">
              {g.rows.map((a) => {
                const [Icon, tone] = look(a.action)
                const time = new Date(a.created_at)
                return (
                  <li key={a.id}>
                    <button type="button" onClick={() => onSelect(a)} aria-label={actionLabel(a.action)}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left outline-none hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5">
                      <span aria-hidden className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full', tone)}><Icon className="size-4" /></span>
                      <span className="grid min-w-0 flex-1 gap-x-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1fr)] lg:items-center">
                        <span className="text-sm font-semibold [overflow-wrap:anywhere]">{actionLabel(a.action)}</span>
                        <span className="truncate text-sm text-muted-foreground">{entityLabel(a)}</span>
                        <span className="truncate text-caption text-muted-foreground lg:text-sm">{a.actor_name}{a.restaurant_name && ` · ${a.restaurant_name}`}</span>
                      </span>
                      <time dateTime={a.created_at} className="tnum shrink-0 pt-0.5 text-caption text-muted-foreground">{String(time.getHours()).padStart(2, '0')}:{String(time.getMinutes()).padStart(2, '0')}</time>
                    </button>
                  </li>
                )
              })}
            </ul>
          </Card>
        </section>
      ))}
    </div>
  )
}
