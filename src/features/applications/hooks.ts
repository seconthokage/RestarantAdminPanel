import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useT } from '@/hooks/useT'
import { toastError } from '@/lib/errors'
import { keys } from '@/lib/query'
import { api } from '@/services'

type ListParams = Parameters<typeof api.listApplications>[0]

export const useApplications = (params: ListParams) =>
  useQuery({ queryKey: keys.applications.list(params), queryFn: () => api.listApplications(params), placeholderData: keepPreviousData })

export const useApplicationCounts = () => useQuery({ queryKey: keys.applications.counts, queryFn: () => api.getApplicationCounts() })

/** Pending applications badge in the sidebar. */
export const usePendingApplicationsCount = (enabled = true) =>
  useQuery({ queryKey: keys.applications.counts, queryFn: () => api.getApplicationCounts(), enabled, select: (c) => c.pending })

function useInvalidateAfterReview() {
  const qc = useQueryClient()
  return () => Promise.all(
    [keys.applications.all, keys.restaurants.all, keys.overview, keys.activity.all, keys.subscriptions.all, keys.administrators.all, keys.analytics.all]
      .map((queryKey) => qc.invalidateQueries({ queryKey })),
  )
}

export function useApproveApplication() {
  const { t } = useT()
  const nav = useNavigate()
  const done = useInvalidateAfterReview()
  return useMutation({
    mutationFn: (id: string) => api.approveApplication(id),
    onSuccess: ({ restaurant }) => {
      toast.success(t('sa.applications.approved', { name: restaurant.name }), {
        action: { label: t('sa.applications.openRestaurant'), onClick: () => nav(`/platform/restaurants/${restaurant.id}`) },
      })
      return done()
    },
    onError: (e) => toastError(t, e),
  })
}

export function useRejectApplication() {
  const { t } = useT()
  const done = useInvalidateAfterReview()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.rejectApplication(id, reason),
    onSuccess: () => { toast.success(t('sa.applications.rejectedToast')); return done() },
    onError: (e) => toastError(t, e),
  })
}
