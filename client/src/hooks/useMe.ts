import { useQuery } from '@tanstack/react-query'
import { fetchMe } from '../api/account'
import { fetchPlan } from '../api/account'
import { retryUnlessClientError } from '../api/client'

/** The signed-in user (null when signed out). Shared cache key: ['me']. */
export function useMe() {
  const q = useQuery({ queryKey: ['me'], queryFn: fetchMe, staleTime: 30_000, retry: retryUnlessClientError })
  return {
    me: q.data?.user ?? null,
    reason: q.data?.reason,
    isPending: q.isPending,
    error: q.error,
    /** While react-query is still retrying: how many attempts failed so far, and why the last one did */
    failureCount: q.failureCount,
    failureReason: q.failureReason,
    isFetching: q.isFetching,
    refetch: q.refetch,
  }
}

/** The user's plan, limits and today's usage. Shared cache key: ['plan']. */
export function usePlan(enabled = true) {
  return useQuery({ queryKey: ['plan'], queryFn: fetchPlan, enabled, staleTime: 15_000, retry: false })
}
