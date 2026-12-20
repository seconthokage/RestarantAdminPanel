import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { useT } from '@/hooks/useT'
import { useCartStore } from '@/stores/cart'

/** Mounted once in the layout: asks before replacing a cart that belongs to another restaurant. */
export function CartConflictDialog() {
  const { t } = useT()
  const pending = useCartStore((s) => s.pending)
  const current = useCartStore((s) => s.restaurantName)
  const confirm = useCartStore((s) => s.confirmPending)
  const dismiss = useCartStore((s) => s.clearPending)
  return (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(o) => { if (!o) dismiss() }}
      title={t('c.conflict.title', { a: current, b: pending?.restaurantName ?? '' })}
      description={t('c.conflict.text')}
      confirmLabel={t('c.conflict.confirm')}
      onConfirm={confirm}
    />
  )
}
