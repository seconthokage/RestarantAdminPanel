import { Copy, Info } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useT } from '@/hooks/useT'
import { isDemoMode } from '@/services/mode'

/** Shows the raw invite link. It exists only in this component's props: the service never returns it again. */
export function InviteLinkPanel({ url, email, onDone }: { url: string; email: string; onDone: () => void }) {
  const { t } = useT()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success(t('sa.adm.copied'))
    } catch {
      toast.error(t('sa.adm.copyFailed'))
    }
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto px-4">
        <p className="text-sm text-muted-foreground">{t('sa.adm.resultFor', { email })}</p>
        <div className="space-y-1.5">
          <Label htmlFor="invite-link">{t('sa.adm.linkLabel')}</Label>
          <div className="flex gap-2">
            <Input id="invite-link" readOnly value={url} className="min-w-0 flex-1 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
            <Button type="button" variant="outline" onClick={copy}><Copy /> {t('sa.adm.copy')}</Button>
          </div>
        </div>
        <p className="text-sm">{t('sa.adm.shownOnce')}</p>
        {isDemoMode && <p className="flex items-start gap-2 rounded-lg bg-info/10 p-3 text-sm text-info"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />{t('sa.adm.demoNote')}</p>}
      </div>
      <div className="flex flex-col gap-2 p-4"><Button type="button" onClick={onDone}>{t('sa.adm.done')}</Button></div>
    </div>
  )
}
