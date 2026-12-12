import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Notification, NotificationsResponse } from '@/types/contract'
import { profileStore } from '@/stores/profileStore'
import { useNotifications } from './use-notifications'

const apiMocks = vi.hoisted(() => ({
  list: vi.fn(),
  markRead: vi.fn(),
  markAllRead: vi.fn(),
}))

const socketMocks = vi.hoisted(() => ({
  notificationHandler: null as ((notification: Notification) => void) | null,
  unsubscribe: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
  notificationsApi: apiMocks,
}))

vi.mock('@/hooks/use-socket', () => ({
  useSocket: () => ({
    onNotification: (handler: (notification: Notification) => void) => {
      socketMocks.notificationHandler = handler
      return socketMocks.unsubscribe
    },
  }),
}))

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

function notification(id: string, overrides: Partial<Notification> = {}): Notification {
  return {
    id,
    type: 'docs_new',
    severity: 'info',
    title: `Aviso ${id}`,
    read: false,
    createdAt: '2026-12-11T10:00:00.000Z',
    ...overrides,
  }
}

function response(items: Notification[]): NotificationsResponse {
  return {
    notifications: items,
    unreadCount: items.filter((item) => !item.read).length,
    total: items.length,
  }
}

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useNotifications', () => {
  beforeEach(() => {
    apiMocks.list.mockReset()
    apiMocks.markRead.mockReset()
    apiMocks.markAllRead.mockReset()
    socketMocks.notificationHandler = null
    socketMocks.unsubscribe.mockReset()
    profileStore.setState({ activeProfileId: null })
  })

  it('consulta por perfil y no reutiliza los datos del perfil anterior', async () => {
    apiMocks.list.mockImplementation(async () => {
      const id = profileStore.getState().activeProfileId
      return response([notification(`${id}-1`)])
    })

    profileStore.setState({ activeProfileId: 'perfil-a' })
    const { result } = renderHook(() => useNotifications(), { wrapper })

    await waitFor(() => expect(result.current.notifications).toHaveLength(1))
    expect(result.current.notifications[0].id).toBe('perfil-a-1')

    act(() => {
      profileStore.setState({ activeProfileId: 'perfil-b' })
    })

    await waitFor(() => expect(result.current.notifications[0]?.id).toBe('perfil-b-1'))
    expect(apiMocks.list).toHaveBeenCalledTimes(2)
  })

  it('inserta la notificación del socket en el perfil activo', async () => {
    apiMocks.list.mockResolvedValue(response([notification('n-1')]))

    profileStore.setState({ activeProfileId: 'perfil-a' })
    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.total).toBe(1))

    act(() => {
      socketMocks.notificationHandler?.(notification('n-2'))
    })

    await waitFor(() => expect(result.current.total).toBe(2))
    expect(result.current.notifications[0].id).toBe('n-2')
    expect(result.current.unreadCount).toBe(2)
  })

  it('marca una notificación con actualización optimista', async () => {
    apiMocks.list.mockResolvedValue(
      response([notification('n-1'), notification('n-2')])
    )
    apiMocks.markRead.mockResolvedValue({
      notification: notification('n-1', { read: true }),
    })

    profileStore.setState({ activeProfileId: 'perfil-a' })
    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.unreadCount).toBe(2))

    await act(async () => {
      await result.current.markRead('n-1')
    })

    await waitFor(() => expect(result.current.unreadCount).toBe(1))
    expect(result.current.notifications.find((n) => n.id === 'n-1')?.read).toBe(true)
  })

  it('restaura el estado si falla el marcado de todas', async () => {
    apiMocks.list.mockResolvedValue(
      response([notification('n-1'), notification('n-2')])
    )
    let rejectMarkAll: (error: Error) => void = () => {}
    apiMocks.markAllRead.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectMarkAll = reject
      })
    )

    profileStore.setState({ activeProfileId: 'perfil-a' })
    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.unreadCount).toBe(2))

    act(() => {
      void result.current.markAllRead().catch(() => {})
    })

    await waitFor(() => expect(result.current.unreadCount).toBe(0))

    act(() => rejectMarkAll(new Error('falló')))

    await waitFor(() => expect(result.current.unreadCount).toBe(2))
  })
})
