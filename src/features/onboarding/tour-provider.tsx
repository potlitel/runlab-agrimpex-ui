/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useProfileStore } from '@/stores/profileStore'
import { TOUR_MARKER_KEY, TOUR_STEPS, type TourStep } from './steps'

type TourContextValue = {
  open: boolean
  stepIndex: number
  currentStep: TourStep
  seen: boolean
  start: () => void
  next: () => void
  previous: () => void
  close: () => void
  returnFocus: () => void
}

const TourContext = createContext<TourContextValue | null>(null)

export function hasSeenTour(): boolean {
  try {
    return window.localStorage.getItem(TOUR_MARKER_KEY) === 'v1'
  } catch {
    return false
  }
}

function markTourSeen() {
  try {
    window.localStorage.setItem(TOUR_MARKER_KEY, 'v1')
  } catch {
    // El recorrido sigue funcionando aunque el almacenamiento local esté bloqueado.
  }
}

export function TourProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [stepIndex, setStepIndex] = useState(0)
  const [seen, setSeen] = useState(hasSeenTour)
  const initiatorRef = useRef<HTMLElement | null>(null)
  const autoStartedRef = useRef(false)

  const activeProfileId = useProfileStore((s) => s.activeProfileId)
  const hydrated = useProfileStore((s) => s.hydrated)

  const focusInitiator = useCallback(() => {
    const initiator = initiatorRef.current
    if (
      initiator &&
      initiator !== document.body &&
      typeof initiator.focus === 'function'
    ) {
      initiator.focus()
    }
  }, [])

  const close = useCallback(() => {
    setOpen(false)
    setSeen(true)
    markTourSeen()
    // Radix libera el foco al cerrar; devolverlo después de ese ciclo evita que quede en body.
    window.setTimeout(focusInitiator, 0)
  }, [focusInitiator])

  const start = useCallback(() => {
    initiatorRef.current = document.activeElement as HTMLElement | null
    setStepIndex(0)
    setOpen(true)
  }, [])

  const next = useCallback(() => {
    if (stepIndex >= TOUR_STEPS.length - 1) {
      close()
      return
    }
    setStepIndex(stepIndex + 1)
  }, [stepIndex, close])

  const previous = useCallback(() => {
    setStepIndex((index) => Math.max(0, index - 1))
  }, [])

  const returnFocus = focusInitiator

  useEffect(() => {
    if (autoStartedRef.current || seen || !hydrated || !activeProfileId) return
    autoStartedRef.current = true
    start()
  }, [activeProfileId, hydrated, seen, start])

  return (
    <TourContext
      value={{
        open,
        stepIndex,
        currentStep: TOUR_STEPS[stepIndex],
        seen,
        start,
        next,
        previous,
        close,
        returnFocus,
      }}
    >
      {children}
    </TourContext>
  )
}

export function useTour() {
  const context = useContext(TourContext)
  if (!context) throw new Error('useTour debe usarse dentro de TourProvider')
  return context
}
