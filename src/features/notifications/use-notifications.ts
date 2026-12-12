import { useEffect, useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { notificationsApi } from '@/lib/api'
import { useSocket } from '@/hooks/use-socket'
import { useProfileStore } from '@/stores/profileStore'
import type {
  Notification,
  NotificationsResponse,
} from '@/types/contract'

export const NOTIFICATIONS_REFETCH_INTERVAL_MS = 30000

function withNotifications(
  previous: NotificationsResponse,
  notifications: Notification[]
): NotificationsResponse {
  return {
    notifications,
    unreadCount: notifications.filter((item) => !item.read).length,
    total: notifications.length,
  }
}

export function useNotifications() {
  const queryClient = useQueryClient()
  const activeProfileId = useProfileStore((s) => s.activeProfileId)
  const { onNotification } = useSocket(activeProfileId)
  const queryKey = useMemo(
    () => ['notifications', activeProfileId] as const,
    [activeProfileId]
  )

  const query = useQuery({
    queryKey,
    queryFn: () => notificationsApi.list(),
    enabled: !!activeProfileId,
    refetchInterval: NOTIFICATIONS_REFETCH_INTERVAL_MS,
    retry: false,
  })

  // Cada perfil mantiene su propia caché y su propia suscripción de socket.
  useEffect(() => {
    if (!activeProfileId) return
    return onNotification((notification) => {
      queryClient.setQueryData<NotificationsResponse>(queryKey, (previous) => {
        if (!previous) return previous
        if (previous.notifications.some((item) => item.id === notification.id)) {
          return previous
        }
        return withNotifications(previous, [notification, ...previous.notifications])
      })
    })
  }, [activeProfileId, onNotification, queryClient, queryKey])

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<NotificationsResponse>(queryKey)
      if (previous) {
        const notifications = previous.notifications.map((item) =>
          item.id === id ? { ...item, read: true } : item
        )
        queryClient.setQueryData(queryKey, withNotifications(previous, notifications))
      }
      return { previous }
    },
    onError: (error, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous)
      }
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : 'No se pudo marcar la notificación'
      )
    },
    onSuccess: (response) => {
      queryClient.setQueryData<NotificationsResponse>(queryKey, (previous) => {
        if (!previous) return previous
        const notifications = previous.notifications.map((item) =>
          item.id === response.notification.id ? response.notification : item
        )
        return withNotifications(previous, notifications)
      })
    },
  })

  const markAllReadMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<NotificationsResponse>(queryKey)
      if (previous) {
        const notifications = previous.notifications.map((item) => ({
          ...item,
          read: true,
        }))
        queryClient.setQueryData(queryKey, withNotifications(previous, notifications))
      }
      return { previous }
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous)
      }
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : 'No se pudieron marcar las notificaciones'
      )
    },
  })

  const data = query.data

  return {
    notifications: data?.notifications ?? [],
    unreadCount: data?.unreadCount ?? 0,
    total: data?.total ?? 0,
    loading: query.isPending,
    error: query.error
      ? query.error instanceof Error
        ? query.error.message
        : 'No se pudieron cargar las notificaciones'
      : null,
    refetch: () => void query.refetch(),
    markRead: (id: string) => markReadMutation.mutateAsync(id),
    markingRead: markReadMutation.isPending,
    markAllRead: () => markAllReadMutation.mutateAsync(),
    markingAllRead: markAllReadMutation.isPending,
  }
}

export type UseNotificationsReturn = ReturnType<typeof useNotifications>
