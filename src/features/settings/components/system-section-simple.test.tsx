import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SystemSection } from './system-section'
import type { UseSystemSettingsReturn } from '../use-system-settings'

// Mock de useSystemSettings
function makeSettings(overrides: Partial<UseSystemSettingsReturn> = {}): UseSystemSettingsReturn {
  return {
    updates: { enabled: true, repos: [] },
    enabled: true,
    loading: false,
    refreshing: false,
    error: null,
    refetch: () => {},
    update: async () => ({ success: true, results: [] }),
    updating: false,
    lastResult: null,
    updateError: null,
    logs: [],
    logsLoading: false,
    logsError: null,
    historyAvailable: true,
    clearLogs: async () => ({ success: true, cleared: 0 }),
    clearing: false,
    ...overrides,
  } as UseSystemSettingsReturn
}

describe('SystemSection - deployment', () => {
  it('muestra Imagen Docker cuando deployment.mode es image', () => {
    const { container } = render(
      <SystemSection
        settings={makeSettings({
          updates: { enabled: true, repos: [] },
          deployment: { mode: 'image', environment: 'production', canUpdate: false, reason: 'El dashboard corre desde una imagen Docker sin checkouts git.', updateCommand: 'docker compose up -d --build' },
          enabled: true,
        })}
      />
    )
    
    // Imprimimos el HTML para depurar
    console.log(container.innerHTML)
    
    // Buscamos el badge con el texto "Imagen Docker"
    const badge = screen.getByText('Imagen Docker')
    expect(badge).toBeTruthy()
    
    // Si no funciona, intentamos encontrarlo por su contenido HTML
    const badgeByContent = screen.getByText(/Imagen Docker/)
    expect(badgeByContent).toBeTruthy()
    
    // Y también por su data-testid
    const badgeByTestId = screen.getByTestId('enabled-badge')
    expect(badgeByTestId).toBeTruthy()
    expect(badgeByTestId.textContent).toBe('Imagen Docker')
  })
})