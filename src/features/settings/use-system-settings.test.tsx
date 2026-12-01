import { act, render, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { ApiError, type SystemUpdate, type SystemUpdateEventPayload } from '@/types/contract'
import { useSystemSettings, type UseSystemSettingsReturn } from './use-system-settings'

const socket = vi.hoisted(() => ({
  handler: null as ((event: SystemUpdateEventPayload) => void) | null,
}))

vi.mock('@/hooks/use-socket', () => {
  const onSystem = (handler: (event: SystemUpdateEventPayload) => void) => {
    socket.handler = handler
    return () => {
      socket.handler = null
    }
  }
  return { useSocket: () => ({ onSystem }) }
})

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}))

vi.mock('@/lib/api', () => ({
  systemApi: {
    updates: vi.fn(),
    update: vi.fn(),
    updateLog: vi.fn(),
    clearUpdateLog: vi.fn(),
  },
}))

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}))

import { systemApi } from '@/lib/api'

function renderHook() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  let latest: UseSystemSettingsReturn | null = null

  function Harness() {
    latest = useSystemSettings()
    return null
  }

  render(
    <QueryClientProvider client={client}>
      <Harness />
    </QueryClientProvider>
  )

  return { get: () => latest as UseSystemSettingsReturn }
}

const updates = vi.mocked(systemApi.updates)
const update = vi.mocked(systemApi.update)
const updateLog = vi.mocked(systemApi.updateLog)
const clearUpdateLog = vi.mocked(systemApi.clearUpdateLog)

beforeEach(() => {
  updates.mockResolvedValue({ enabled: true, repos: [] })
  updateLog.mockResolvedValue({ entries: [], total: 0, available: true })
})

describe('useSystemSettings — estado', () => {
  it('expone loading/refreshing y un enabled desconocido hasta la respuesta', async () => {
    let resolveUpdates!: (value: SystemUpdate) => void
    updates.mockReturnValue(
      new Promise<SystemUpdate>((resolve) => {
        resolveUpdates = resolve
      })
    )

    const hook = renderHook()
    expect(hook.get().enabled).toBeNull()
    expect(hook.get().loading).toBe(true)
    expect(hook.get().refreshing).toBe(true)

    await act(async () => {
      resolveUpdates({ enabled: true, repos: [] })
    })

    await waitFor(() => expect(hook.get().enabled).toBe(true))
    expect(hook.get().loading).toBe(false)
    expect(hook.get().refreshing).toBe(false)
  })

  it('conserva el último estado conocido cuando falla un refresco', async () => {
    updates.mockResolvedValue({
      enabled: true,
      repos: [{ key: 'backend', ok: true, behind: 0 }],
    })

    const hook = renderHook()
    await waitFor(() => expect(hook.get().enabled).toBe(true))

    updates.mockRejectedValueOnce(new ApiError(500, { error: 'Estado no disponible' }))
    await act(async () => {
      hook.get().refetch()
    })

    await waitFor(() => expect(hook.get().error).toBe('Estado no disponible'))
    expect(hook.get().enabled).toBe(true)
    expect(hook.get().updates?.repos).toHaveLength(1)
  })

  it('expone canUpdate según el despliegue', async () => {
    updates.mockResolvedValue({
      enabled: true,
      repos: [],
      deployment: { mode: 'image', environment: 'production', canUpdate: false, reason: 'test', updateCommand: 'docker compose up -d --build' },
    })
    const hook = renderHook()
    await waitFor(() => expect(hook.get().deployment?.mode).toBe('image'))
    expect(hook.get().deployment?.canUpdate).toBe(false)
  })

  it('expone canUpdate true en git desarrollo', async () => {
    updates.mockResolvedValue({
      enabled: true,
      repos: [],
      deployment: { mode: 'git', environment: 'development', canUpdate: true },
    })
    const hook = renderHook()
    await waitFor(() => expect(hook.get().deployment?.mode).toBe('git'))
    expect(hook.get().deployment?.canUpdate).toBe(true)
  })

  it('expone canUpdate false en git producción sin opt-in', async () => {
    updates.mockResolvedValue({
      enabled: true,
      repos: [],
      deployment: { mode: 'git', environment: 'production', canUpdate: false, reason: 'La auto-actualización está deshabilitada.', updateCommand: 'docker compose up -d --build' },
    })
    const hook = renderHook()
    await waitFor(() => expect(hook.get().deployment?.mode).toBe('git'))
    expect(hook.get().deployment?.canUpdate).toBe(false)
  })

  it('expone canUpdate false en mixed', async () => {
    updates.mockResolvedValue({
      enabled: true,
      repos: [],
      deployment: { mode: 'mixed', environment: 'development', canUpdate: false, reason: 'Faltan checkouts git.', updateCommand: 'docker compose up -d --build' },
    })
    const hook = renderHook()
    await waitFor(() => expect(hook.get().deployment?.mode).toBe('mixed'))
    expect(hook.get().deployment?.canUpdate).toBe(false)
  })
})

describe('useSystemSettings — actualización', () => {
  it('expone el resultado de la respuesta HTTP', async () => {
    update.mockResolvedValue({
      success: true,
      results: [{ key: 'backend', updated: true }],
    })

    const hook = renderHook()
    await act(async () => {
      await hook.get().update('secreto')
    })

    await waitFor(() => expect(hook.get().lastResult).not.toBeNull())
    expect(hook.get().lastResult?.data.success).toBe(true)
    expect(hook.get().updateError).toBeNull()
  })

  it('registra el rechazo de la API sin toast para ApiError', async () => {
    update.mockRejectedValueOnce(new ApiError(401, { error: 'Token inválido' }))

    const hook = renderHook()
    await act(async () => {
      try {
        await hook.get().update('secreto')
      } catch {
        // El hook consume el error y lo expone.
      }
    })

    await waitFor(() => expect(hook.get().updateError).toBe('Token inválido'))
    expect(hook.get().lastResult).toBeNull()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('usa toast solo para errores que no son de la API', async () => {
    update.mockRejectedValueOnce(new Error('offline'))

    const hook = renderHook()
    await act(async () => {
      try {
        await hook.get().update('secreto')
      } catch {
        // El hook consume el error y lo expone.
      }
    })

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('offline'))
    expect(hook.get().updateError).toBe('offline')
  })
})

describe('useSystemSettings — bitácora', () => {
  it('fusiona el historial con el evento del socket y deduplica', async () => {
    updateLog.mockResolvedValue({
      entries: [{ id: 'persistido', at: 1, message: 'Persistido', type: 'info' }],
      total: 1,
      available: true,
    })

    const hook = renderHook()
    await waitFor(() => expect(hook.get().logs).toHaveLength(1))

    await act(async () => {
      socket.handler?.({ id: 'vivo', at: 2, message: 'En vivo', type: 'success' })
      socket.handler?.({ id: 'vivo', at: 2, message: 'En vivo', type: 'success' })
    })

    await waitFor(() => expect(hook.get().logs).toHaveLength(2))
    expect(hook.get().logs.map((entry) => entry.message)).toEqual([
      'Persistido',
      'En vivo',
    ])
  })

  it('degrada a eventos en vivo si el historial no está disponible', async () => {
    updateLog.mockRejectedValue(new ApiError(404, { error: 'Not Found' }))

    const hook = renderHook()
    await waitFor(() => expect(hook.get().logsError).toBe('Not Found'))

    expect(hook.get().historyAvailable).toBe(false)
    await act(async () => {
      socket.handler?.({ id: 'vivo', at: 1, message: 'En vivo', type: 'info' })
    })
    await waitFor(() => expect(hook.get().logs).toHaveLength(1))
    expect(hook.get().logs[0].message).toBe('En vivo')
  })

  it('vacía historial y vista solo tras una limpieza confirmada', async () => {
    updateLog.mockResolvedValue({
      entries: [{ id: 'uno', at: 1, message: 'Uno' }],
      total: 1,
      available: true,
    })
    clearUpdateLog.mockResolvedValue({ success: true, cleared: 1 })

    const hook = renderHook()
    await waitFor(() => expect(hook.get().logs).toHaveLength(1))

    await act(async () => {
      await hook.get().clearLogs('secreto')
    })

    expect(clearUpdateLog).toHaveBeenCalledWith('secreto')
    await waitFor(() => expect(hook.get().logs).toHaveLength(0))
    expect(toast.success).toHaveBeenCalled()
  })

  it('conserva la vista si la limpieza es rechazada', async () => {
    updateLog.mockResolvedValue({
      entries: [{ id: 'uno', at: 1, message: 'Uno' }],
      total: 1,
      available: true,
    })
    clearUpdateLog.mockRejectedValue(new ApiError(503, { error: 'Deshabilitado' }))

    const hook = renderHook()
    await waitFor(() => expect(hook.get().logs).toHaveLength(1))

    await act(async () => {
      try {
        await hook.get().clearLogs('secreto')
      } catch {
        // El hook informa el rechazo y conserva la vista.
      }
    })

    expect(hook.get().logs).toHaveLength(1)
    expect(toast.error).toHaveBeenCalled()
  })
})
