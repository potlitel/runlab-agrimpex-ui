import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FirstStepsTour } from './first-steps-tour'
import { TOUR_MARKER_KEY, TOUR_STEPS } from './steps'
import { TourProvider, useTour } from './tour-provider'

const mocks = vi.hoisted(() => ({
  pathname: '/',
  navigate: vi.fn(),
  reduced: false,
}))

vi.mock('@tanstack/react-router', () => ({
  useLocation: () => ({ pathname: mocks.pathname }),
  useNavigate: () => mocks.navigate,
  Link: ({
    to,
    children,
    onClick,
  }: {
    to: string
    children: React.ReactNode
    onClick?: () => void
  }) => (
    <a
      href={to}
      onClick={(event) => {
        event.preventDefault()
        onClick?.()
      }}
    >
      {children}
    </a>
  ),
}))

vi.mock('@/stores/profileStore', () => ({ useProfileStore: () => null }))

vi.mock('motion/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('motion/react')>()
  return { ...actual, useReducedMotion: () => mocks.reduced }
})

function Start() {
  const { start } = useTour()
  return <button onClick={start}>iniciar</button>
}

function renderTour(
  targets: React.ReactNode = <div data-tour-step='profile'>Perfil</div>
) {
  return render(
    <TourProvider>
      {targets}
      <Start />
      <FirstStepsTour />
    </TourProvider>
  )
}

function start() {
  const button = screen.getByRole('button', { name: 'iniciar' })
  button.focus()
  fireEvent.click(button)
  return button
}

beforeEach(() => {
  window.localStorage.clear()
  mocks.pathname = '/'
  mocks.navigate.mockClear()
  mocks.reduced = false
})

describe('FirstStepsTour', () => {
  it('no navega con el recorrido cerrado y avanza al pulsar «Siguiente»', async () => {
    mocks.pathname = '/reports'
    renderTour(<div>Sin objetivo</div>)
    await new Promise((resolve) => setTimeout(resolve, 1200))
    expect(mocks.navigate).not.toHaveBeenCalled()

    start()
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByText('Paso 2 de 5')).toBeTruthy()
  })

  it('muestra un indicador de progreso que avanza con los pasos', () => {
    renderTour()
    start()
    expect(document.querySelectorAll('[data-tour-progress]')).toHaveLength(
      TOUR_STEPS.length
    )
    expect(
      document.querySelectorAll('[data-tour-progress][data-active="true"]')
    ).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(
      document.querySelectorAll('[data-tour-progress][data-active="true"]')
    ).toHaveLength(2)
  })

  it('muestra el contador, el texto del paso y resalta el objetivo real', async () => {
    renderTour()
    start()
    expect(screen.getByText('Paso 1 de 5')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Perfil activo' })).toBeTruthy()
    expect(screen.getByText(/contexto global/)).toBeTruthy()
    await waitFor(() =>
      expect(
        document
          .querySelector('[data-tour-step="profile"]')
          ?.classList.contains('tour-highlight')
      ).toBe(true)
    )
  })

  it('cierra con Escape devolviendo el foco, sin navegar y registrando el marcador', async () => {
    renderTour()
    const button = start()
    const dialog = screen.getByRole('dialog')
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(window.localStorage.getItem(TOUR_MARKER_KEY)).toBe('v1')
    expect(mocks.navigate).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(button))
  })

  it('cierra con «Omitir» y con clic fuera sin bloquear la interfaz', () => {
    renderTour()
    start()
    fireEvent.click(screen.getByRole('button', { name: 'Omitir' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(window.localStorage.getItem(TOUR_MARKER_KEY)).toBe('v1')

    start()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(mocks.navigate).not.toHaveBeenCalled()
  })

  it('atrapa el foco con Tab y desactiva la animación con movimiento reducido', () => {
    mocks.reduced = true
    renderTour()
    start()
    const dialog = screen.getByRole('dialog')
    expect(dialog.className).toContain('animate-none')

    const close = within(dialog).getByRole('button', {
      name: 'Cerrar recorrido',
    })
    const next = within(dialog).getByRole('button', { name: 'Siguiente' })
    next.focus()
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(document.activeElement).toBe(close)

    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(next)
  })

  it('ofrece reanudar o cerrar cuando el objetivo no existe', async () => {
    renderTour(<div>Sin objetivo</div>)
    start()
    expect(await screen.findByRole('status')).toBeTruthy()
    expect(screen.getByText(/No encontramos el elemento/)).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reanudar' }))
    expect(await screen.findByRole('status')).toBeTruthy()
  })

  it('navega a la ruta del paso cuando el objetivo está en otra vista', async () => {
    renderTour()
    start()
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(mocks.navigate).toHaveBeenCalledWith({ to: '/tests' })
    expect(await screen.findByRole('status')).toBeTruthy()
  })

  it('enlaza la guía de flujo en vivo desde el paso del catálogo', () => {
    renderTour()
    start()
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    const link = screen.getByRole('link', {
      name: /Ver guía del flujo en vivo/,
    })
    expect(link.getAttribute('href')).toBe('/live-flow')
    fireEvent.click(link)
    expect(window.localStorage.getItem(TOUR_MARKER_KEY)).toBe('v1')
  })

  it('explica la dependencia del agente y enlaza a /agent-flow', () => {
    mocks.pathname = '/tests'
    renderTour(
      <>
        <div data-tour-step='profile' />
        <div data-tour-step='catalog-refresh' />
        <div data-tour-step='run-controls' />
      </>
    )
    start()
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))

    expect(screen.getByText(/Si no lo está/)).toBeTruthy()
    const link = screen.getByRole('link', { name: /Ver flujo del agente/ })
    expect(link.getAttribute('href')).toBe('/agent-flow')
    expect(mocks.navigate).toHaveBeenCalledWith({ to: '/docker' })
    fireEvent.click(link)
    expect(window.localStorage.getItem(TOUR_MARKER_KEY)).toBe('v1')
  })
})
