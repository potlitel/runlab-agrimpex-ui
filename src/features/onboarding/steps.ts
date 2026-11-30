import type { FileRoutesByFullPath } from '@/routeTree.gen'

export const TOUR_MARKER_KEY = 'runlab:guided-onboarding:v1'

export type TourRoute = keyof FileRoutesByFullPath

export type TourStepId =
  'profile' | 'catalog-refresh' | 'run-controls' | 'docker-agent' | 'reports'

export type TourStep = {
  id: TourStepId
  route: TourRoute
  selector: string
  title: string
  body: string
  side: 'top' | 'bottom' | 'left' | 'right'
  link?: { to: TourRoute; label: string }
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'profile',
    route: '/',
    selector: '[data-tour-step="profile"]',
    title: 'Perfil activo',
    body: 'El perfil activo es el contexto global: determina endpoints, sala Socket.io, configuración y módulos disponibles. Cambiarlo recarga las vistas.',
    side: 'right',
  },
  {
    id: 'catalog-refresh',
    route: '/tests',
    selector: '[data-tour-step="catalog-refresh"]',
    title: 'Catálogo de specs',
    body: 'El listado puede estar desfasado. Pulsa «Actualizar» para recolectar los specs desde el projectPath configurado antes de seleccionar tests.',
    side: 'bottom',
    link: { to: '/live-flow', label: 'Ver guía del flujo en vivo' },
  },
  {
    id: 'run-controls',
    route: '/tests',
    selector: '[data-tour-step="run-controls"]',
    title: 'Configuración de corrida',
    body: 'Aquí se combinan proyecto, grep, workers y fuente de entorno. El entorno guardado tiene prioridad sobre el archivo .env; los parámetros KEY=VALUE se aplican al ejecutar.',
    side: 'top',
  },
  {
    id: 'docker-agent',
    route: '/docker',
    selector: '[data-tour-step="docker-agent"]',
    title: 'Docker y agente',
    body: 'La ejecución con Docker depende de que el agente de la workstation asignada al perfil esté conectado. Si no lo está, esta vista muestra nodos simulados y no afirma que la ejecución remota esté disponible.',
    side: 'left',
    link: { to: '/agent-flow', label: 'Ver flujo del agente' },
  },
  {
    id: 'reports',
    route: '/reports',
    selector: '[data-tour-step="reports"]',
    title: 'Reportes y evidencias',
    body: 'Cada corrida queda en el historial con métricas, PDF y evidencias. Abre el detalle de un reporte para ver capturas, logs y resultado por test.',
    side: 'top',
  },
]

export function stepSelector(id: TourStepId): string {
  return `[data-tour-step="${id}"]`
}
