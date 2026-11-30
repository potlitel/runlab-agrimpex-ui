import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { ExternalLink, RotateCcw, X } from 'lucide-react'
import { m, useReducedMotion } from 'motion/react'
import { DURATION, EASE_OUT, SPRING_SOFT } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { TOUR_STEPS, type TourStep } from './steps'
import { useTour } from './tour-provider'

const TARGET_POLL_MS = 30
const TARGET_TIMEOUT_MS = 900

function useStepTarget(step: TourStep, active: boolean) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [targets, setTargets] = useState<Record<string, HTMLElement | null>>({})
  const [missingSteps, setMissingSteps] = useState<Record<string, boolean>>({})
  const [attempt, setAttempt] = useState(0)
  const lastRoutedStep = useRef<string | null>(null)

  const stored = targets[step.id]
  const target = stored && document.contains(stored) ? stored : null
  const missing = missingSteps[step.id] ?? false

  useEffect(() => {
    if (!active) {
      lastRoutedStep.current = null
      return
    }
    let cancelled = false
    const find = () => document.querySelector<HTMLElement>(step.selector)

    // Solo navegamos cuando cambia el paso, nunca cuando el usuario navega por su cuenta.
    if (step.route !== pathname && lastRoutedStep.current !== step.id) {
      lastRoutedStep.current = step.id
      void navigate({ to: step.route })
    }

    let elapsed = 0
    const interval = window.setInterval(() => {
      if (cancelled) return
      const element = find()
      if (element) {
        setTargets((prev) => ({ ...prev, [step.id]: element }))
        setMissingSteps((prev) => ({ ...prev, [step.id]: false }))
        window.clearInterval(interval)
        return
      }
      elapsed += TARGET_POLL_MS
      if (elapsed >= TARGET_TIMEOUT_MS) {
        setMissingSteps((prev) => ({ ...prev, [step.id]: true }))
        window.clearInterval(interval)
      }
    }, TARGET_POLL_MS)

    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [step, step.id, pathname, navigate, attempt, active])

  const retry = useCallback(() => {
    setMissingSteps((prev) => ({ ...prev, [step.id]: false }))
    setAttempt((value) => value + 1)
  }, [step.id])

  return { target, missing, retry }
}

function useAnchorRect(target: HTMLElement | null) {
  const [state, setState] = useState<{
    target: HTMLElement
    rect: DOMRect
  } | null>(null)

  useLayoutEffect(() => {
    if (!target) return
    const update = () =>
      setState({ target, rect: target.getBoundingClientRect() })
    queueMicrotask(update)
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [target])

  return state?.target === target ? state.rect : null
}

export function FirstStepsTour() {
  const tour = useTour()
  const { target, missing, retry } = useStepTarget(tour.currentStep, tour.open)
  const rect = useAnchorRect(target)
  const contentRef = useRef<HTMLDivElement>(null)
  const reducedMotion = useReducedMotion()
  const { stepIndex, currentStep, open, next, previous, close, returnFocus } =
    tour
  const isLast = stepIndex === TOUR_STEPS.length - 1
  const [direction, setDirection] = useState(1)

  function handleNext() {
    setDirection(1)
    next()
  }

  function handlePrevious() {
    setDirection(-1)
    previous()
  }

  useEffect(() => {
    if (!target) return
    target.classList.add('tour-highlight')
    return () => target.classList.remove('tour-highlight')
  }, [target])

  useEffect(() => {
    if (open && !missing) {
      contentRef.current?.querySelector<HTMLElement>('button')?.focus()
    }
  }, [open, missing, stepIndex])

  useEffect(() => {
    if (!open || missing) return
    const handleOutside = (event: PointerEvent) => {
      if (contentRef.current?.contains(event.target as Node)) return
      close()
    }
    document.addEventListener('pointerdown', handleOutside, true)
    return () =>
      document.removeEventListener('pointerdown', handleOutside, true)
  }, [open, missing, close])

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Tab' || !contentRef.current) return
    const focusable = Array.from(
      contentRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      )
    )
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  if (!open) return null

  if (missing) {
    return (
      <div
        role='status'
        className='fixed start-1/2 bottom-4 z-50 w-80 -translate-x-1/2 rounded-md border bg-popover p-4 text-sm shadow-md'
      >
        <p className='text-muted-foreground'>
          No encontramos el elemento de este paso. Puedes reintentar o cerrar el
          recorrido.
        </p>
        <div className='mt-3 flex justify-end gap-2'>
          <Button size='sm' variant='outline' onClick={retry}>
            <RotateCcw className='size-4' /> Reanudar
          </Button>
          <Button size='sm' onClick={close}>
            Cerrar
          </Button>
        </div>
      </div>
    )
  }

  const anchorStyle: React.CSSProperties = {
    position: 'fixed',
    left: rect?.left ?? 0,
    top: rect?.top ?? 0,
    width: rect?.width ?? 0,
    height: rect?.height ?? 0,
    pointerEvents: 'none',
  }

  return (
    <Popover open={open} modal={false}>
      <PopoverAnchor asChild>
        <span aria-hidden='true' style={anchorStyle} />
      </PopoverAnchor>
      <PopoverContent
        ref={contentRef}
        data-tour-popover=''
        role='dialog'
        aria-label={`Primeros pasos: ${currentStep.title}`}
        side={currentStep.side}
        align='start'
        sideOffset={10}
        className={cn('w-80', reducedMotion && 'animate-none transition-none')}
        onKeyDown={handleKeyDown}
        onEscapeKeyDown={close}
        onInteractOutside={close}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus()
        }}
      >
        <div className='mb-3 flex gap-1' aria-hidden='true'>
          {TOUR_STEPS.map((step, index) => (
            <m.span
              key={step.id}
              data-tour-progress=''
              data-active={index <= stepIndex ? 'true' : 'false'}
              className='h-1 flex-1 rounded-full bg-primary'
              style={{ originX: 0 }}
              initial={false}
              animate={{
                scaleX: index <= stepIndex ? 1 : 0,
                opacity: index <= stepIndex ? 1 : 0.3,
              }}
              transition={
                reducedMotion
                  ? { duration: 0 }
                  : {
                      duration: DURATION.base,
                      ease: EASE_OUT,
                      delay: index * 0.035,
                    }
              }
            />
          ))}
        </div>
        <div className='flex items-center justify-between gap-2'>
          <m.span
            key={stepIndex}
            initial={reducedMotion ? false : { opacity: 0, x: direction * 18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: DURATION.base, ease: EASE_OUT }
            }
            className='text-xs font-semibold text-primary'
          >
            Paso {stepIndex + 1} de {TOUR_STEPS.length}
          </m.span>
          <Button
            size='icon'
            variant='ghost'
            className='size-6'
            aria-label='Cerrar recorrido'
            onClick={close}
          >
            <X className='size-4' />
          </Button>
        </div>
        <m.div
          key={stepIndex}
          initial={reducedMotion ? false : { opacity: 0, x: direction * 18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { duration: DURATION.base, ease: EASE_OUT }
          }
        >
          <h2 className='mt-1 text-sm font-semibold'>{currentStep.title}</h2>
          <p className='mt-2 text-sm leading-relaxed text-muted-foreground'>
            {currentStep.body}
          </p>
          {currentStep.link ? (
            <Link
              to={currentStep.link.to}
              onClick={close}
              className='mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline'
            >
              {currentStep.link.label}
              <ExternalLink className='size-3' aria-hidden='true' />
            </Link>
          ) : null}
        </m.div>
        <div className='mt-4 flex items-center justify-between gap-2'>
          <Button
            size='sm'
            variant='ghost'
            onClick={handlePrevious}
            disabled={stepIndex === 0}
          >
            Anterior
          </Button>
          <div className='flex items-center gap-2'>
            <Button size='sm' variant='ghost' onClick={close}>
              Omitir
            </Button>
            <m.div
              className='inline-flex'
              whileHover={reducedMotion ? undefined : { scale: 1.04 }}
              whileTap={reducedMotion ? undefined : { scale: 0.97 }}
              transition={SPRING_SOFT}
            >
              <Button size='sm' onClick={handleNext}>
                {isLast ? 'Finalizar' : 'Siguiente'}
              </Button>
            </m.div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
