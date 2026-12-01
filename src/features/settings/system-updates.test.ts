import { describe, expect, it } from 'vitest'
import type { SystemUpdateLogEntry } from '@/types/contract'
import {
  MAX_SYSTEM_LOGS,
  mergeSystemLogs,
  repoStatusView,
} from './system-updates'

describe('repoStatusView', () => {
  it('prioriza el error aunque el repo se marque como actualizado', () => {
    const view = repoStatusView({
      key: 'backend',
      label: 'Backend',
      ok: false,
      error: 'No es un repositorio git',
      updated: true,
    })
    expect(view.badgeLabel).toBe('Error')
    expect(view.badgeVariant).toBe('destructive')
    expect(view.summary).toBe('No es un repositorio git')
    expect(view.isError).toBe(true)
  })

  it('describe un repo actualizado e instalado', () => {
    const view = repoStatusView({
      key: 'frontend',
      label: 'Frontend',
      ok: true,
      updated: true,
      installed: true,
      branch: 'main',
      head: 'abc123 feat: algo',
    })
    expect(view.badgeLabel).toBe('Actualizado')
    expect(view.summary).toBe('Actualizado e instalado')
    expect(view.facts).toEqual(
      expect.arrayContaining([
        { label: 'Rama', value: 'main' },
        { label: 'Commit', value: 'abc123 feat: algo' },
      ])
    )
  })

  it('marca pendiente por behind y advierte por cambios locales', () => {
    const view = repoStatusView({
      key: 'api',
      ok: true,
      behind: 3,
      dirty: 2,
    })
    expect(view.badgeLabel).toBe('Pendiente')
    expect(view.summary).toContain('3 commit(s)')
    expect(view.warning).toContain('2 archivo(s)')
    expect(view.facts).toEqual(
      expect.arrayContaining([
        { label: 'Pendientes', value: '3 commit(s) por detrás' },
        { label: 'Cambios locales', value: '2 archivo(s) modificados' },
      ])
    )
  })

  it('muestra cambios locales cuando no hay commits pendientes', () => {
    const view = repoStatusView({ key: 'ui', ok: true, behind: 0, dirty: 1 })
    expect(view.badgeLabel).toBe('Cambios locales')
    expect(view.summary).toContain('1 archivo(s)')
    expect(view.warning).toBeTruthy()
  })

  it('tolera repos sin campos conocidos y conserva la etiqueta', () => {
    const view = repoStatusView({
      key: 'extra',
      label: 'Repo extra',
      ok: true,
      behind: 0,
      algoNuevo: { anidado: true },
    })
    expect(view.title).toBe('Repo extra')
    expect(view.badgeLabel).toBe('Al día')
    expect(view.facts).toEqual([
      { label: 'Pendientes', value: 'Sin commits pendientes' },
    ])
  })

  it('muestra badge Sin git y resumen neutral cuando isRepo=false en modo mixto', () => {
    const view = repoStatusView(
      {
        key: 'frontend',
        label: 'Frontend',
        ok: false,
        error: 'No es un repositorio git',
        dir: '/app/frontend',
      },
      undefined,
      { mode: 'mixed' }
    )
    expect(view.badgeLabel).toBe('Sin git')
    expect(view.badgeVariant).toBe('outline')
    expect(view.summary).toBe('Sin checkout git en /app/frontend.')
    expect(view.warning).toBe('Se actualiza con la imagen Docker, no con git.')
    expect(view.isError).toBe(false)
  })

  it('muestra badge Sin git y resumen neutral cuando isRepo=false en modo imagen', () => {
    const view = repoStatusView(
      {
        key: 'frontend',
        label: 'Frontend',
        ok: false,
        error: 'No es un repositorio git',
        dir: '/app/frontend',
      },
      undefined,
      { mode: 'image' }
    )
    expect(view.badgeLabel).toBe('Sin git')
    expect(view.badgeVariant).toBe('outline')
    expect(view.summary).toBe('Sin checkout git en /app/frontend.')
    expect(view.warning).toBe('Se actualiza con la imagen Docker, no con git.')
    expect(view.isError).toBe(false)
  })

  it('preserva el badge Error y summary cuando isRepo=false en modo git', () => {
    const view = repoStatusView(
      {
        key: 'frontend',
        label: 'Frontend',
        ok: false,
        error: 'No es un repositorio git',
      },
      undefined,
      { mode: 'git' }
    )
    expect(view.badgeLabel).toBe('Error')
    expect(view.badgeVariant).toBe('destructive')
    expect(view.summary).toBe('No es un repositorio git')
    expect(view.isError).toBe(true)
  })
})

describe('mergeSystemLogs', () => {
  const at = (n: number, message: string, extra: Partial<SystemUpdateLogEntry> = {}) => ({
    at: n,
    message,
    ...extra,
  })

  it('deduplica por id entre historial y socket', () => {
    const entry = at(2, 'Actualizando', { id: 'log-2' })
    const merged = mergeSystemLogs([at(1, 'Inicio', { id: 'log-1' }), entry], [entry])
    expect(merged).toHaveLength(2)
    expect(merged.map((entry) => entry.message)).toEqual(['Inicio', 'Actualizando'])
  })

  it('deduplica por contenido cuando falta el id', () => {
    const entry = at(5, 'Mismo evento', { type: 'info' })
    const merged = mergeSystemLogs([entry], [{ ...entry }])
    expect(merged).toHaveLength(1)
  })

  it('ordena por fecha aunque lleguen desordenados', () => {
    const merged = mergeSystemLogs(
      [at(30, 'tercero'), at(10, 'primero')],
      [at(20, 'segundo')]
    )
    expect(merged.map((entry) => entry.message)).toEqual([
      'primero',
      'segundo',
      'tercero',
    ])
  })

  it('recorta al límite conservando los más recientes', () => {
    const persisted = Array.from({ length: MAX_SYSTEM_LOGS + 10 }, (_, i) =>
      at(i, `evento-${i}`)
    )
    const merged = mergeSystemLogs(persisted, [])
    expect(merged).toHaveLength(MAX_SYSTEM_LOGS)
    expect(merged[0].message).toBe('evento-10')
    expect(merged[merged.length - 1].message).toBe(`evento-${MAX_SYSTEM_LOGS + 9}`)
  })

  it('ignora entradas sin mensaje', () => {
    const merged = mergeSystemLogs(
      [{ at: 1, message: '' } as SystemUpdateLogEntry],
      [at(2, 'válido')]
    )
    expect(merged).toHaveLength(1)
    expect(merged[0].message).toBe('válido')
  })
})
