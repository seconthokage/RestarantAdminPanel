import type { TKey } from '@/lib/i18n'
import type { ActivityLog } from '@/types/db'

export const ACTIVITY_ACTIONS = [
  'restaurant.approved', 'restaurant.suspended', 'restaurant.reactivated', 'application.rejected',
  'plan.created', 'plan.updated', 'settings.updated', 'admin.invited',
  'admin.invitation_revoked', 'admin.invitation_resent', 'admin.invitation_accepted', 'admin.suspended', 'admin.reactivated', 'admin.permissions_updated', 'admin.membership_removed',
  'category.created', 'category.updated', 'category.deleted', 'category.reordered', 'product.created', 'product.updated', 'product.deleted',
  'order.created', 'order.status_changed', 'table.created', 'table.updated', 'table.deleted', 'table.status_changed', 'restaurant.updated', 'restaurant.branding_updated', 'restaurant.image_uploaded', 'restaurant.image_deleted', 'settings.image_uploaded', 'settings.image_deleted',
  'promotion.created', 'promotion.updated', 'promotion.deleted',
] as const

export const activityLabelKey = (action: string): TKey | null =>
  (ACTIVITY_ACTIONS as readonly string[]).includes(action) ? (`sa.activity.actions.${action.replace('.', '_')}` as TKey) : null

/** Metadata keys that must never be shown. */
const SECRET = /pass|secret|token|key|auth/i

export function safeMetadata(meta: ActivityLog['metadata']): [string, string][] {
  return Object.entries(meta)
    .filter(([k]) => !SECRET.test(k))
    .map(([k, v]) => [k, typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)])
}

export const entityName = (log: Pick<ActivityLog, 'metadata'>) => (typeof log.metadata.name === 'string' ? log.metadata.name : '')
