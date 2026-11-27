import { useQuery } from '@tanstack/react-query'
import { fetchMe } from '../api/account'
import { fetchPlan } from '../api/account'

/** The signed-in user (null when signed out). Shared cache key: ['me']. */
export function useMe() {
  const q = useQuery({ queryKey: ['me'], queryFn: fetchMe, staleTime: 30_000, retry: false })
  return { me: q.data?.user ?? null, reason: q.data?.reason, isPending: q.isPending, error: q.error }
}

/** The user's plan, limits and today's usage. Shared cache key: ['plan']. */
export function usePlan(enabled = true) {
  return useQuery({ queryKey: ['plan'], queryFn: fetchPlan, enabled, staleTime: 15_000, retry: false })
}
