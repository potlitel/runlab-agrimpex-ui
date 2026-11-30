import { render, screen, fireEvent } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TOUR_MARKER_KEY, TOUR_STEPS } from './steps'
import { TourProvider, hasSeenTour, useTour } from './tour-provider'

const mocks = vi.hoisted(() => ({
  profileState: {
    activeProfileId: null as string | null,
    hydrated: false,
  },
}))

vi.mock('@/stores/profileStore', () => ({
  useProfileStore: (
    selector: (state: {
      activeProfileId: string | null
      hydrated: boolean
    }) => unknown
  ) => selector(mocks.profileState),
}))

function Probe() {
  const { open, stepIndex, seen, start, next, previous, close } = useTour()
  return (
    <div>
      <span data-testid='state'>{`open:${open} index:${stepIndex} seen:${seen}`}</span>
      <button onClick={start}>iniciar</button>
      <button onClick={next}>siguiente</button>
      <button onClick={previous}>anterior</button>
      <button onClick={close}>cerrar</button>
    </div>
  )
}

function renderTour() {
  return render(
    <TourProvider>
      <Probe />
    </TourProvider>
  )
}

beforeEach(() => {
  window.localStorage.clear()
  mocks.profileState.activeProfileId = null
  mocks.profileState.hydrated = false
})

describe('TourProvider', () => {
  it('start abre en el paso 1 y next/previous respetan los límites', () => {
    renderTour()
    expect(screen.getByTestId('state').textContent).toBe(
      'open:false index:0 seen:false'
    )

    fireEvent.click(screen.getByRole('button', { name: 'iniciar' }))
    expect(screen.getByTestId('state').textContent).toBe(
      'open:true index:0 seen:false'
    )

    fireEvent.click(screen.getByRole('button', { name: 'siguiente' }))
    expect(screen.getByTestId('state').textContent).toBe(
      'open:true index:1 seen:false'
    )

    fireEvent.click(screen.getByRole('button', { name: 'anterior' }))
    expect(screen.getByTestId('state').textContent).toBe(
      'open:true index:0 seen:false'
    )

    fireEvent.click(screen.getByRole('button', { name: 'anterior' }))
    expect(screen.getByTestId('state').textContent).toBe(
      'open:true index:0 seen:false'
    )
  })

  it('cerrar registra el marcador versionado y next en el último paso también cierra', () => {
    renderTour()
    fireEvent.click(screen.getByRole('button', { name: 'iniciar' }))
    for (let i = 0; i < TOUR_STEPS.length; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'siguiente' }))
    }
    expect(screen.getByTestId('state').textContent).toBe(
      `open:false index:${TOUR_STEPS.length - 1} seen:true`
    )
    expect(window.localStorage.getItem(TOUR_MARKER_KEY)).toBe('v1')
    expect(hasSeenTour()).toBe(true)
  })

  it('inicia automáticamente una sola vez con perfil activo e hidratado', () => {
    mocks.profileState.activeProfileId = 'profile-1'
    mocks.profileState.hydrated = true
    const { rerender } = renderTour()
    expect(screen.getByTestId('state').textContent).toBe(
      'open:true index:0 seen:false'
    )

    fireEvent.click(screen.getByRole('button', { name: 'siguiente' }))
    mocks.profileState.activeProfileId = 'profile-2'
    rerender(
      <TourProvider>
        <Probe />
      </TourProvider>
    )
    expect(screen.getByTestId('state').textContent).toBe(
      'open:true index:1 seen:false'
    )
  })

  it('no reinicia automáticamente tras omitirlo y permite reingreso manual', () => {
    mocks.profileState.activeProfileId = 'profile-1'
    mocks.profileState.hydrated = true
    const { unmount } = renderTour()
    fireEvent.click(screen.getByRole('button', { name: 'cerrar' }))
    expect(window.localStorage.getItem(TOUR_MARKER_KEY)).toBe('v1')
    unmount()

    renderTour()
    expect(screen.getByTestId('state').textContent).toBe(
      'open:false index:0 seen:true'
    )

    fireEvent.click(screen.getByRole('button', { name: 'iniciar' }))
    expect(screen.getByTestId('state').textContent).toBe(
      'open:true index:0 seen:true'
    )
  })
})
