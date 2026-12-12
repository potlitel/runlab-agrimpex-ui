import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Notification } from '@/types/contract'
import { useSocket } from './use-socket'

const mocks = vi.hoisted(() => ({
  on: vi.fn(),
  off: vi.fn(),
}))

vi.mock('@/lib/socket', () => ({
  getRawSocket: () => ({ on: mocks.on, off: mocks.off }),
  connect: vi.fn(),
  disconnect: vi.fn(),
  joinProfile: vi.fn(),
}))

describe('useSocket.onNotification', () => {
  it('suscribe notification:new, entrega el payload y se desuscribe', () => {
    const { result, unmount } = renderHook(() => useSocket())
    const handler = vi.fn()
    let unsubscribe: (() => void) | undefined

    act(() => {
      unsubscribe = result.current.onNotification(handler)
    })

    expect(mocks.on).toHaveBeenCalledTimes(1)
    const [event, wrapped] = mocks.on.mock.calls[0] as [
      string,
      (payload: Notification) => void,
    ]
    expect(event).toBe('notification:new')

    const notification: Notification = {
      id: 'n-1',
      type: 'docs_new',
      severity: 'info',
      title: 'Nuevo documento: guia.md',
      read: false,
      createdAt: '2026-12-11T10:00:00.000Z',
    }
    act(() => wrapped(notification))
    expect(handler).toHaveBeenCalledWith(notification)

    act(() => unsubscribe?.())
    expect(mocks.off).toHaveBeenCalledWith('notification:new', wrapped)

    unmount()
  })
})
