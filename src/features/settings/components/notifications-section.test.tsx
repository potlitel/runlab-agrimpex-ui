import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { NotificationsSection } from './notifications-section'

function switchFor(label: string): HTMLElement {
  return screen.getByRole('switch', { name: label })
}

describe('NotificationsSection', () => {
  it('refleja la configuración guardada del perfil', () => {
    render(
      <NotificationsSection
        value={{ enabled: true, docs: false, testFailures: true }}
        onChange={vi.fn()}
      />
    )

    expect(switchFor('Habilitar notificaciones').getAttribute('aria-checked')).toBe(
      'true'
    )
    expect(switchFor('Documentación nueva').getAttribute('aria-checked')).toBe(
      'false'
    )
    expect(switchFor('Fallos de tests').getAttribute('aria-checked')).toBe('true')
  })

  it('usa defaults cuando el perfil no tiene notificaciones configuradas', () => {
    render(<NotificationsSection onChange={vi.fn()} />)

    expect(switchFor('Habilitar notificaciones').getAttribute('aria-checked')).toBe(
      'false'
    )
    expect(switchFor('Documentación nueva').getAttribute('aria-checked')).toBe(
      'true'
    )
  })

  it('emite el objeto completo al cambiar un switch', () => {
    const onChange = vi.fn()
    render(
      <NotificationsSection
        value={{ enabled: false, docs: true, testFailures: true }}
        onChange={onChange}
      />
    )

    fireEvent.click(switchFor('Habilitar notificaciones'))

    expect(onChange).toHaveBeenCalledWith({
      enabled: true,
      docs: true,
      testFailures: true,
    })
  })

  it('deshabilita las fuentes mientras las notificaciones están apagadas', () => {
    render(
      <NotificationsSection
        value={{ enabled: false, docs: true, testFailures: true }}
        onChange={vi.fn()}
      />
    )

    expect(
      (switchFor('Documentación nueva') as HTMLButtonElement).disabled
    ).toBe(true)
    expect((switchFor('Fallos de tests') as HTMLButtonElement).disabled).toBe(
      true
    )
  })
})
