import { useCallback, useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { systemApi } from '@/lib/api'
import {
  ApiError,
  type SystemUpdate,
  type SystemUpdateLogEntry,
  type SystemUpdateLogResponse,
} from '@/types/contract'
import { useSocket } from '@/hooks/use-socket'
import { mergeSystemLogs } from './system-updates'

export interface SystemUpdateResult {
  data: SystemUpdate
  at: number
}

function msg(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message || fallback
  if (error instanceof Error && error.message) return error.message
  return fallback
}

export function useSystemSettings() {
  const queryClient = useQueryClient()
  const [liveLogs, setLiveLogs] = useState<SystemUpdateLogEntry[]>([])
  const [lastResult, setLastResult] = useState<SystemUpdateResult | null>(null)
  const [updateError, setUpdateError] = useState<string | null>(null)
  const { onSystem } = useSocket(null)

  const updatesQuery = useQuery({
    queryKey: ['system', 'updates'],
    queryFn: () => systemApi.updates(),
    retry: false,
  })

  const logsQuery = useQuery({
    queryKey: ['system', 'update-log'],
    queryFn: () => systemApi.updateLog(200),
    retry: false,
    staleTime: 30_000,
  })

  useEffect(() => {
    return onSystem((event) => {
      const entry: SystemUpdateLogEntry = {
        ...event,
        at: event.at ?? Date.now(),
      }
      setLiveLogs((prev) => mergeSystemLogs(prev, [entry]))
    })
  }, [onSystem])

  const updateMutation = useMutation({
    mutationFn: (token: string) => systemApi.update(token),
    onMutate: () => {
      setLastResult(null)
      setUpdateError(null)
    },
    onSuccess: (data) => {
      setLastResult({ data, at: Date.now() })
      setUpdateError(null)
      void updatesQuery.refetch()
      void logsQuery.refetch()
    },
    onError: (error) => {
      const message = msg(error, 'No se pudo ejecutar la actualización')
      setUpdateError(message)
      if (!(error instanceof ApiError)) toast.error(message)
    },
  })

  const clearMutation = useMutation({
    mutationFn: (token: string) => systemApi.clearUpdateLog(token),
    onSuccess: (result) => {
      setLiveLogs([])
      queryClient.setQueryData<SystemUpdateLogResponse>(['system', 'update-log'], {
        entries: [],
        total: 0,
        available: true,
      })
      toast.success(
        result.cleared > 0
          ? `Bitácora limpiada (${result.cleared} evento(s))`
          : 'La bitácora ya estaba vacía'
      )
    },
    onError: (error) => {
      toast.error(msg(error, 'No se pudo limpiar la bitácora'))
    },
  })

  const { mutateAsync: clearUpdateLog } = clearMutation
  const clearLogs = useCallback(
    (token: string) => clearUpdateLog(token),
    [clearUpdateLog]
  )

  const updates = updatesQuery.data ?? null

  return {
    updates,
    deployment: updatesQuery.data?.deployment,
    enabled: updatesQuery.data === undefined ? null : updatesQuery.data.enabled === true,
    loading: updatesQuery.isPending,
    refreshing: updatesQuery.isFetching,
    error: updatesQuery.error
      ? msg(updatesQuery.error, 'No se pudo consultar el estado de actualizaciones')
      : null,
    refetch: () => void updatesQuery.refetch(),

    update: (token: string) => updateMutation.mutateAsync(token),
    updating: updateMutation.isPending,
    lastResult,
    updateError,

    logs: mergeSystemLogs(logsQuery.data?.entries ?? [], liveLogs),
    logsLoading: logsQuery.isPending,
    logsError: logsQuery.error
      ? msg(logsQuery.error, 'No se pudo cargar el historial de eventos')
      : null,
    historyAvailable: logsQuery.isSuccess && logsQuery.data?.available !== false,
    clearLogs,
    clearing: clearMutation.isPending,
  }
}

export type UseSystemSettingsReturn = ReturnType<typeof useSystemSettings>
