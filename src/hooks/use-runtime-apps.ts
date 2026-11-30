import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { RuntimeAppsSnapshot } from '@/types/contract'
import { runtimeApi } from '@/lib/api'
import { useSocket } from '@/hooks/use-socket'

export function runtimeAppsQueryKey(profileId: string | null | undefined) {
  return ['runtime-apps', profileId ?? 'none'] as const
}

export function useRuntimeApps(profileId?: string | null) {
  const queryClient = useQueryClient()
  const { onRuntimeAppsStatus } = useSocket(profileId)

  const query = useQuery({
    queryKey: runtimeAppsQueryKey(profileId),
    queryFn: () => runtimeApi.status(),
    enabled: !!profileId,
    retry: false,
  })

  useEffect(() => {
    if (!profileId) return
    return onRuntimeAppsStatus((payload) => {
      if (payload.profileId !== profileId) return
      queryClient.setQueryData(runtimeAppsQueryKey(profileId), payload as RuntimeAppsSnapshot)
    })
  }, [onRuntimeAppsStatus, profileId, queryClient])

  const check = useMutation({
    mutationFn: (id?: string) => runtimeApi.check(id),
    onSuccess: (snapshot) => {
      queryClient.setQueryData(runtimeAppsQueryKey(profileId), snapshot)
    },
  })
  const start = useMutation({
    mutationFn: (id: string) => runtimeApi.start(id),
    onSuccess: (result) => {
      if (result.snapshot) queryClient.setQueryData(runtimeAppsQueryKey(profileId), result.snapshot)
    },
  })
  const stop = useMutation({
    mutationFn: (id: string) => runtimeApi.stop(id),
    onSuccess: (result) => {
      if (result.snapshot) queryClient.setQueryData(runtimeAppsQueryKey(profileId), result.snapshot)
    },
  })
  const startAll = useMutation({
    mutationFn: () => runtimeApi.startAll(),
    onSuccess: (result) => {
      if (result.snapshot) queryClient.setQueryData(runtimeAppsQueryKey(profileId), result.snapshot)
    },
  })
  const stopAll = useMutation({
    mutationFn: () => runtimeApi.stopAll(),
    onSuccess: (result) => {
      if (result.snapshot) queryClient.setQueryData(runtimeAppsQueryKey(profileId), result.snapshot)
    },
  })

  return {
    snapshot: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    check,
    start,
    stop,
    startAll,
    stopAll,
  }
}
