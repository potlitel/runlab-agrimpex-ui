import type { FileRoutesByFullPath } from '@/routeTree.gen'
import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  type TourRoute,
  type TourStepId,
  TOUR_STEPS,
  stepSelector,
} from './steps'

const TARGET_FILES: Record<TourStepId, string> = {
  profile: 'profile-session/profile-switcher.tsx',
  'catalog-refresh': 'execution/components/test-explorer.tsx',
  'run-controls': 'execution/components/run-controls.tsx',
  'docker-agent': 'docker/docker-page.tsx',
  reports: 'reports/reports-page.tsx',
}

const sources = import.meta.glob('../**/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

describe('TOUR_STEPS', () => {
  it('mantiene el orden de los cinco pasos y sus ids son únicos', () => {
    expect(TOUR_STEPS.map((step) => step.id)).toEqual([
      'profile',
      'catalog-refresh',
      'run-controls',
      'docker-agent',
      'reports',
    ])
    expect(new Set(TOUR_STEPS.map((step) => step.id)).size).toBe(
      TOUR_STEPS.length
    )
  })

  it('usa selectores data-tour-step coherentes con cada id', () => {
    for (const step of TOUR_STEPS) {
      expect(step.selector).toBe(stepSelector(step.id))
      expect(step.selector).toBe(`[data-tour-step="${step.id}"]`)
    }
  })

  it('apunta a rutas existentes y enlaza solo a las guías disponibles', () => {
    expectTypeOf<TourRoute>().toExtend<keyof FileRoutesByFullPath>()

    for (const step of TOUR_STEPS) {
      expect(step.route.startsWith('/')).toBe(true)
      if (step.link) {
        expect(['/live-flow', '/agent-flow']).toContain(step.link.to)
        expect(step.link.label.length).toBeGreaterThan(0)
      }
    }
    expect(
      TOUR_STEPS.find((step) => step.id === 'catalog-refresh')?.link?.to
    ).toBe('/live-flow')
    expect(
      TOUR_STEPS.find((step) => step.id === 'docker-agent')?.link?.to
    ).toBe('/agent-flow')
  })

  it('cada paso tiene un ancla data-tour-step en su vista', () => {
    for (const step of TOUR_STEPS) {
      const entry = Object.entries(sources).find(([path]) =>
        path.endsWith(TARGET_FILES[step.id])
      )
      expect(entry).toBeDefined()
      expect(entry?.[1]).toContain(`data-tour-step='${step.id}'`)
    }
  })
})
