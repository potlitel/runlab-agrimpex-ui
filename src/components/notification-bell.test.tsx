import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Notification } from '@/types/contract'
import { NotificationBell } from './notification-bell'

const mocks = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
}))

vi.mock('@/features/notifications/use-notifications', () => ({
  useNotifications: () => mocks.state,
}))

function notification(id: string, overrides: Partial<Notification> = {}): Notification {
  return {
    id,
    type: 'docs_new',
    severity: 'info',
    title: `Aviso ${id}`,
    body: `docs/${id}.md`,
    read: false,
    createdAt: new Date().toISOString(),
    ...overrides,
  }
}

function setState(overrides: Record<string, unknown> = {}) {
  mocks.state = {
    notifications: [],
    unreadCount: 0,
    total: 0,
    loading: false,
    error: null,
    refetch: vi.fn(),
    markRead: vi.fn(async () => ({})),
    markingRead: false,
    markAllRead: vi.fn(async () => ({})),
    markingAllRead: false,
    ...overrides,
  }
  return mocks.state as {
    markRead: ReturnType<typeof vi.fn>
    markAllRead: ReturnType<typeof vi.fn>
  }
}

describe('NotificationBell', () => {
  beforeEach(() => {
    setState()
  })

  it('muestra el badge con el total de no leídas', () => {
    setState({
      notifications: [notification('n-1')],
      unreadCount: 3,
      total: 3,
    })
    render(<NotificationBell />)

    expect(screen.getByTestId('notification-badge').textContent).toBe('3')
    expect(
      screen.getByRole('button', { name: 'Notificaciones (3 sin leer)' })
    ).toBeTruthy()
  })

  it('oculta el badge cuando no hay no leídas y muestra el estado vacío', async () => {
    render(<NotificationBell />)

    expect(screen.queryByTestId('notification-badge')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Notificaciones' }))
    expect(await screen.findByTestId('notifications-empty')).toBeTruthy()
  })

  it('limita el badge a 99+', () => {
    setState({ unreadCount: 150, total: 150 })
    render(<NotificationBell />)
    expect(screen.getByTestId('notification-badge').textContent).toBe('99+')
  })

  it('lista por severidad, distingue no leídas y marca al seleccionar', async () => {
    const state = setState({
      notifications: [
        notification('n-1', { severity: 'error', title: 'Error de test' }),
        notification('n-2', { severity: 'warning', title: 'Aviso' }),
        notification('n-3', { severity: 'info', title: 'Documento', read: true }),
      ],
      unreadCount: 2,
      total: 3,
    })
    render(<NotificationBell />)

    fireEvent.click(screen.getByRole('button', { name: 'Notificaciones (2 sin leer)' }))

    expect(await screen.findByText('Error de test')).toBeTruthy()
    expect(document.querySelector('.lucide-circle-x')).toBeTruthy()
    expect(document.querySelector('.lucide-triangle-alert')).toBeTruthy()
    expect(document.querySelector('.lucide-info')).toBeTruthy()

    const rows = document.querySelectorAll('button[data-unread="true"]')
    expect(rows).toHaveLength(2)
    expect(rows[0].className).toContain('bg-muted/50')

    const readRow = screen.getByText('Documento').closest('button')
    expect(readRow?.getAttribute('data-unread')).toBeNull()
    expect(readRow?.className).not.toContain('bg-muted/50')

    fireEvent.click(screen.getByText('Error de test'))
    await waitFor(() => expect(state.markRead).toHaveBeenCalledWith('n-1'))

    fireEvent.click(screen.getByText('Documento'))
    expect(state.markRead).toHaveBeenCalledTimes(1)
  })

  it('marca todas como leídas', async () => {
    const state = setState({ unreadCount: 1, notifications: [notification('n-1')] })
    render(<NotificationBell />)

    fireEvent.click(screen.getByRole('button', { name: 'Notificaciones (1 sin leer)' }))
    fireEvent.click(await screen.findByText('Marcar todas como leídas'))

    await waitFor(() => expect(state.markAllRead).toHaveBeenCalledTimes(1))
  })

  it('deshabilita marcar todas cuando no hay pendientes', async () => {
    render(<NotificationBell />)
    fireEvent.click(screen.getByRole('button', { name: 'Notificaciones' }))

    const button = (await screen.findByText(
      'Marcar todas como leídas'
    )) as HTMLButtonElement
    expect(button.disabled).toBe(true)
  })
})
