import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SystemUpdate, SystemUpdateLogEntry } from '@/types/contract'
import type { UseSystemSettingsReturn } from '../use-system-settings'
import { SystemSection } from './system-section'

function makeSettings(
  overrides: Partial<UseSystemSettingsReturn> = {}
): UseSystemSettingsReturn {
  return {
    updates: { enabled: true, repos: [] },
    enabled: true,
    loading: false,
    refreshing: false,
    error: null,
    refetch: vi.fn(),
    update: vi.fn(async (): Promise<SystemUpdate> => ({ success: true, results: [] })),
    updating: false,
    lastResult: null,
    updateError: null,
    logs: [],
    logsLoading: false,
    logsError: null,
    historyAvailable: true,
    clearLogs: vi.fn(async () => ({ success: true, cleared: 0 })),
    clearing: false,
    ...overrides,
  } as UseSystemSettingsReturn
}

function log(at: number, message: string, extra: Partial<SystemUpdateLogEntry> = {}) {
  return { at, message, ...extra }
}

describe('SystemSection — estado y refresco', () => {
  it('deshabilita y gira el botón Actualizar durante un refresco', () => {
    render(<SystemSection settings={makeSettings({ refreshing: true })} />)
    const button = screen.getByRole('button', { name: 'Actualizar' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(button.querySelector('svg')?.getAttribute('class')).toContain('animate-spin')
  })

  it('muestra el modo imagen cuando canUpdate es false en imagen', () => {
    render(
      <SystemSection
        settings={makeSettings({
          updates: { enabled: true, repos: [] },
          deployment: { mode: 'image', environment: 'production', canUpdate: false, reason: 'El dashboard corre desde una imagen Docker sin checkouts git.', updateCommand: 'docker compose up -d --build' },
          enabled: true,
        })}
      />
    )
    expect(screen.getByText('Imagen Docker')).toBeTruthy()
    expect(screen.getByText(/El dashboard corre desde una imagen Docker sin checkouts git/)).toBeTruthy()
    expect(screen.getByText('docker compose up -d --build')).toBeTruthy()
  })

  it('muestra el modo git desarrollo cuando canUpdate es true', () => {
    render(
      <SystemSection
        settings={makeSettings({
          updates: { enabled: true, repos: [] },
          deployment: { mode: 'git', environment: 'development', canUpdate: true },
          enabled: true,
        })}
      />
    )
    expect(screen.getByText('Git · desarrollo')).toBeTruthy()
    expect(screen.getByText('Checkouts git en desarrollo: la auto-actualización está disponible con el token.')).toBeTruthy()
  })

  it('muestra el modo git producción cuando canUpdate es false', () => {
    render(
      <SystemSection
        settings={makeSettings({
          updates: { enabled: true, repos: [] },
          deployment: { mode: 'git', environment: 'production', canUpdate: false, reason: 'La auto-actualización está deshabilitada.', updateCommand: 'docker compose up -d --build' },
          enabled: true,
        })}
      />
    )
    expect(screen.getByText('Git · producción')).toBeTruthy()
    expect(screen.getByText('La auto-actualización está deshabilitada.')).toBeTruthy()
  })

  it('muestra el modo mixto cuando deployment.mode es mixed', () => {
    render(
      <SystemSection
        settings={makeSettings({
          updates: { enabled: true, repos: [] },
          deployment: { mode: 'mixed', environment: 'development', canUpdate: false, reason: 'Faltan checkouts git.', updateCommand: 'docker compose up -d --build' },
          enabled: true,
        })}
      />
    )
    expect(screen.getByText('Repositorios mixtos')).toBeTruthy()
    expect(screen.getByText('Faltan checkouts git.')).toBeTruthy()
  })

  it('no presenta como deshabilitada una consulta en curso', () => {
    render(<SystemSection settings={makeSettings({ loading: true, enabled: null })} />)
    expect(screen.getByText('Consultando…')).toBeTruthy()
    expect(screen.queryByText('Actualización remota deshabilitada')).toBeNull()
  })

  it('distingue estado desconocido de deshabilitado', () => {
    const { unmount } = render(
      <SystemSection settings={makeSettings({ enabled: null })} />
    )
    expect(screen.getByText('Estado desconocido')).toBeTruthy()
    expect(screen.queryByText('Actualización remota deshabilitada')).toBeNull()
    unmount()

    render(
      <SystemSection
        settings={makeSettings({ enabled: false, updates: { enabled: false, repos: [] } })}
      />
    )
    expect(screen.getByText('Actualización remota deshabilitada')).toBeTruthy()
  })
})

describe('SystemSection — repositorios', () => {
  it('muestra un resumen legible y conserva los datos crudos', () => {
    render(
      <SystemSection
        settings={makeSettings({
          updates: {
            enabled: true,
            repos: [
              {
                key: 'backend',
                label: 'Backend',
                ok: true,
                branch: 'main',
                head: 'abc123 feat: algo',
                behind: 2,
                dirty: 1,
              },
              { key: 'frontend', label: 'Frontend', ok: false, error: 'No es un repositorio git' },
              { key: 'extra', label: 'Repo extra', ok: true, behind: 0, campoNuevo: 'valor' },
            ],
          },
          deployment: { mode: 'git', environment: 'development', canUpdate: true },
        })}
      />
    )

    expect(screen.getByText('Backend')).toBeTruthy()
    expect(screen.getByText('Pendiente')).toBeTruthy()
    expect(screen.getByText('2 commit(s) por detrás')).toBeTruthy()
    expect(screen.getByText(/1 archivo\(s\) con cambios locales/)).toBeTruthy()

    expect(screen.getByText('Frontend')).toBeTruthy()
    // Buscamos el badge con el texto "Error"
    const errorBadge = screen.getByText('Error')
    expect(errorBadge).toBeTruthy()
    expect(errorBadge.closest('div')).toBeTruthy()
    expect(screen.getByText('No es un repositorio git')).toBeTruthy()

    expect(screen.getByText('Repo extra')).toBeTruthy()
    expect(screen.getByText('Al día')).toBeTruthy()
    expect(screen.getAllByText('Ver datos crudos')).toHaveLength(3)
    expect(screen.getByText(/"campoNuevo": "valor"/)).toBeTruthy()
  })
})

describe('SystemSection — resultado de actualización', () => {
  it('muestra el resultado de la respuesta sin depender del socket', () => {
    render(
      <SystemSection
        settings={makeSettings({
          lastResult: {
            at: Date.now(),
            data: {
              success: true,
              results: [
                { key: 'backend', label: 'Backend', updated: true },
                { key: 'frontend', label: 'Frontend', updated: false },
              ],
            },
          },
        })}
      />
    )

    expect(screen.getByRole('status').textContent).toContain('Actualización procesada')
    expect(screen.getByText(/Actualizados: Backend/)).toBeTruthy()
    expect(screen.getByText(/Sin cambios: Frontend/)).toBeTruthy()
  })

  it('muestra el error de la API y conserva el token ante un rechazo', async () => {
    const update = vi.fn(async () => {
      throw new Error('Token inválido')
    })
    render(<SystemSection settings={makeSettings({ update: update as never })} />)

    const input = screen.getByLabelText('Token de actualización') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'secreto' } })
    fireEvent.click(screen.getByRole('button', { name: /Ejecutar actualización/ }))

    await vi.waitFor(() => expect(update).toHaveBeenCalledWith('secreto'))
    expect(input.value).toBe('secreto')
  })

  it('limpia el token después de una actualización exitosa', async () => {
    const update = vi.fn(async (): Promise<SystemUpdate> => ({
      success: true,
      results: [{ key: 'backend', updated: true }],
    }))
    render(<SystemSection settings={makeSettings({ update: update as never })} />)

    const input = screen.getByLabelText('Token de actualización') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'secreto' } })
    fireEvent.click(screen.getByRole('button', { name: /Ejecutar actualización/ }))

    await vi.waitFor(() => expect(update).toHaveBeenCalledWith('secreto'))
    await vi.waitFor(() => expect(input.value).toBe(''))
  })

  it('muestra updateError con role alert', () => {
    render(<SystemSection settings={makeSettings({ updateError: 'La actualización falló' })} />)
    expect(screen.getByRole('alert').textContent).toContain('La actualización falló')
  })
})

describe('SystemSection — error de consulta', () => {
  it('mantiene habilitado el formulario aunque falle el estado', () => {
    const refetch = vi.fn()
    render(
      <SystemSection
        settings={makeSettings({
          error: 'No se pudo consultar el estado',
          enabled: null,
          updates: null,
          refetch,
        })}
      />
    )

    expect(screen.getByRole('alert').textContent).toContain('No se pudo consultar el estado')
    expect(screen.getByText('Estado desconocido')).toBeTruthy()

    const input = screen.getByLabelText('Token de actualización') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'secreto' } })
    const execute = screen.getByRole('button', {
      name: /Ejecutar actualización/,
    }) as HTMLButtonElement
    expect(execute.disabled).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }))
    expect(refetch).toHaveBeenCalledOnce()
  })

  it('conserva el último estado conocido junto al error', () => {
    render(
      <SystemSection
        settings={makeSettings({
          error: 'Fallo de red',
          enabled: true,
          updates: { enabled: true, repos: [{ key: 'backend', ok: true, behind: 0 }] },
        })}
      />
    )
    expect(screen.getByText('Actualización remota habilitada')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Fallo de red')
  })
})

describe('SystemSection — bitácora', () => {
  it('muestra el historial y los eventos en vivo', () => {
    render(
      <SystemSection
        settings={makeSettings({
          logs: [log(1, 'Inicio', { id: 'uno' }), log(2, 'Fin', { id: 'dos', type: 'success' })],
        })}
      />
    )
    expect(screen.getByText('Inicio')).toBeTruthy()
    expect(screen.getByText('Fin')).toBeTruthy()
  })

  it('avisa cuando el historial no está disponible y deshabilita la limpieza', () => {
    render(
      <SystemSection
        settings={makeSettings({
          historyAvailable: false,
          logsError: 'Not Found',
          logs: [log(1, 'Evento en vivo')],
        })}
      />
    )
    expect(screen.getByText(/Historial no disponible/)).toBeTruthy()
    expect(screen.getByText(/Not Found/)).toBeTruthy()
    expect(screen.getByText('Evento en vivo')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Limpiar' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('pide el token para limpiar la bitácora persistida', () => {
    render(
      <SystemSection
        settings={makeSettings({ logs: [log(1, 'Evento')] })}
      />
    )
    expect(screen.getByText(/Ingresa el token de actualización/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Limpiar' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('limpia con el token y muestra el progreso', async () => {
    const clearLogs = vi.fn(async () => ({ success: true, cleared: 1 }))
    render(
      <SystemSection
        settings={makeSettings({
          logs: [log(1, 'Evento')],
          clearLogs: clearLogs as never,
          clearing: true,
        })}
      />
    )

    const input = screen.getByLabelText('Token de actualización') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'secreto' } })
    expect(screen.getByText('Limpiando…')).toBeTruthy()
    expect((screen.getByRole('button', { name: /Limpiando/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(clearLogs).not.toHaveBeenCalled()
  })

  it('envía el token al limpiar la bitácora', async () => {
    const clearLogs = vi.fn(async () => ({ success: true, cleared: 1 }))
    render(
      <SystemSection
        settings={makeSettings({
          logs: [log(1, 'Evento')],
          clearLogs: clearLogs as never,
        })}
      />
    )

    const input = screen.getByLabelText('Token de actualización') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'secreto' } })
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }))

    await vi.waitFor(() => expect(clearLogs).toHaveBeenCalledWith('secreto'))
  })

  it('conserva los eventos si la limpieza es rechazada', async () => {
    const clearLogs = vi.fn(async () => {
      throw new Error('Token inválido')
    })
    render(
      <SystemSection
        settings={makeSettings({
          logs: [log(1, 'Evento persistente', { id: 'uno' })],
          clearLogs: clearLogs as never,
        })}
      />
    )

    const input = screen.getByLabelText('Token de actualización') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'secreto' } })
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }))

    await vi.waitFor(() => expect(clearLogs).toHaveBeenCalledWith('secreto'))
    expect(screen.getByText('Evento persistente')).toBeTruthy()
  })
})
