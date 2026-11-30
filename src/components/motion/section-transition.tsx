import { m, useReducedMotion } from 'motion/react'
import { sectionIn, sectionStagger } from '@/lib/motion'
import { cn } from '@/lib/utils'

type SectionTransitionProps = {
  children: React.ReactNode
  className?: string
}

/** Contenedor que escalona la entrada de las secciones hijas. */
export function SectionGroup({ children, className }: SectionTransitionProps) {
  const reducedMotion = useReducedMotion()
  return (
    <m.div
      className={className}
      variants={reducedMotion ? undefined : sectionStagger}
      initial={reducedMotion ? false : 'hidden'}
      animate={reducedMotion ? false : 'show'}
    >
      {children}
    </m.div>
  )
}

/** Sección individual: hereda el escalonado del grupo o entra sola si es standalone. */
export function SectionItem({
  children,
  className,
  standalone = false,
}: SectionTransitionProps & { standalone?: boolean }) {
  const reducedMotion = useReducedMotion()
  const standaloneProps = standalone
    ? {
        initial: reducedMotion ? false : 'hidden',
        animate: reducedMotion ? false : 'show',
      }
    : {}

  return (
    <m.div
      className={cn(className)}
      variants={reducedMotion ? undefined : sectionIn}
      {...standaloneProps}
    >
      {children}
    </m.div>
  )
}
