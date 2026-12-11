import {
  Activity,
  LayoutDashboard,
  FlaskConical,
  BarChart3,
  BookOpen,
  Bug,
  Variable,
  Container,
  CalendarClock,
  Database,
  Settings,
  Workflow,
} from 'lucide-react'
import { type SidebarData } from '../types'

export const sidebarData: SidebarData = {
  user: {
    name: 'QA Engineer',
    email: 'qa@agrimpex.local',
    avatar: '/avatars/shadcn.jpg',
  },
  teams: [
    {
      name: 'RunLab Agrimpex',
      logo: FlaskConical,
      plan: 'QA Automation',
    },
  ],
  navGroups: [
    {
      title: 'General',
      items: [
        {
          title: 'Dashboard',
          url: '/',
          icon: LayoutDashboard,
        },
      ],
    },
    {
      title: 'Ejecución',
      items: [
        {
          title: 'Flujo en vivo',
          url: '/live-flow',
          icon: Workflow,
        },
        {
          title: 'Tests',
          url: '/tests',
          icon: FlaskConical,
        },
        {
          title: 'Reportes',
          url: '/reports',
          icon: BarChart3,
        },
        {
          title: 'Docs Casos de Prueba',
          url: '/docs',
          icon: BookOpen,
        },
        {
          title: 'Evidencia de fallos',
          url: '/errors',
          icon: Bug,
        },
      ],
    },
    {
      title: 'Configuración',
      items: [
        {
          title: 'Entornos',
          url: '/env',
          icon: Variable,
        },
        {
          title: 'Docker',
          url: '/docker',
          icon: Container,
        },
        {
          title: 'Flujo del agente',
          url: '/agent-flow',
          icon: Workflow,
        },
        {
          title: 'Calendarización',
          url: '/schedules',
          icon: CalendarClock,
        },
        {
          title: 'Datos de prueba',
          url: '/data',
          icon: Database,
        },
      ],
    },
    {
      title: 'Sistema',
      items: [
        {
          title: 'Salud',
          url: '/health',
          icon: Activity,
        },
        {
          title: 'Ajustes',
          url: '/settings',
          icon: Settings,
        },
      ],
    },
  ],
}
