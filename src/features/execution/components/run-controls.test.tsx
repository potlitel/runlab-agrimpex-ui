import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { TestTree } from '@/types/contract'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { RunControls } from './run-controls'
import { buildRunOptions, DEFAULT_RUN_FORM } from './run-form'

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

vi.mock('@/lib/api', () => ({
  envApi: { files: vi.fn().mockResolvedValue({ files: [] }) },
  profilesApi: { list: vi.fn().mockResolvedValue({}) },
}))

vi.mock('@/stores/profileStore', () => ({
  useProfileStore: (
    selector: (state: { activeProfileId: string | null }) => unknown
  ) => selector({ activeProfileId: 'profile-1' }),
}))

const tree: TestTree = { total: 2, projects: ['chromium'], files: {} }

type Props = React.ComponentProps<typeof RunControls>

function renderControls(overrides: Partial<Props> = {}) {
  const props: Props = {
    tree,
    selected: [],
    running: false,
    runPending: false,
    abortPending: false,
    onRun: vi.fn(),
    onAbort: vi.fn(),
    parseParams: vi.fn(() => ({})),
    ...overrides,
  }
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return {
    props,
    ...render(
      <QueryClientProvider client={queryClient}>
        <RunControls {...props} />
      </QueryClientProvider>
    ),
  }
}

describe('RunControls', () => {
  it('muestra el número final de tests seleccionados y el estado de inicio', () => {
    const { rerender, props } = renderControls({
      selected: ['tests/a.spec.ts::uno', 'tests/b.spec.ts::dos'],
    })
    expect(
      screen.getByRole('button', { name: 'Ejecutar 2 tests' })
    ).toBeTruthy()

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <RunControls {...props} runPending={true} />
      </QueryClientProvider>
    )
    expect(screen.getByRole('button', { name: 'Iniciando…' })).toBeTruthy()
  })

  it('conserva el estado deshabilitado de abortar y su texto de acción', () => {
    const { rerender, props } = renderControls()
    const abort = screen.getByRole('button', { name: 'Abortar' })
    expect(abort.hasAttribute('disabled')).toBe(true)

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <RunControls {...props} running={true} abortPending={true} />
      </QueryClientProvider>
    )
    expect(
      screen
        .getByRole('button', { name: 'Abortando…' })
        .hasAttribute('disabled')
    ).toBe(true)
  })

  it('muestra ayuda sobre la prioridad de entorno sin iniciar el recorrido', () => {
    renderControls()
    fireEvent.click(
      screen.getByRole('button', { name: 'Ayuda sobre fuentes de entorno' })
    )
    expect(
      screen.getByText(/tiene prioridad sobre el «Archivo .env del proyecto»/)
    ).toBeTruthy()
    expect(screen.queryByText('Paso 1 de 5')).toBeNull()
  })

  it('usa el único proyecto del catálogo y lo envía en onRun', () => {
    const onRun = vi.fn()
    renderControls({
      tree: { total: 1, projects: ['chromium'], files: {} },
      selected: ['tests/a.spec.ts::uno'],
      onRun,
    })

    expect(screen.queryByText('Todos los proyectos')).toBeNull()
    expect(screen.getAllByText('chromium').length).toBeGreaterThan(0)

    const run = screen.getByRole('button', { name: 'Ejecutar 1 test' })
    expect(run.hasAttribute('disabled')).toBe(false)
    fireEvent.click(run)
    expect(onRun).toHaveBeenCalledOnce()
    expect(onRun.mock.calls[0][0]).toMatchObject({
      testIds: ['tests/a.spec.ts::uno'],
      project: 'chromium',
    })
  })

  it('con varios projects exige elegir uno antes de ejecutar y el proyecto es readonly', () => {
    renderControls({
      tree: { total: 1, projects: ['chromium', 'firefox', 'webkit'], files: {} },
      selected: ['tests/a.spec.ts::uno'],
    })

    expect(screen.queryByText('Todos los proyectos')).toBeNull()
    expect(screen.getByText('Filtra un proyecto en el catálogo para ejecutar.')).toBeTruthy()
    expect(screen.getByLabelText('Proyecto').getAttribute('aria-readonly')).toBe('true')
    expect(
      screen.getByRole('button', { name: 'Ejecutar 1 test' }).hasAttribute('disabled')
    ).toBe(true)
    expect(screen.getByTestId('run-scope').textContent).toContain(
      'No se ejecutan: chromium, firefox, webkit'
    )
  })

  it('muestra el alcance de la corrida: proyecto, tests, entorno y Docker', () => {
    renderControls({
      tree: { total: 2, projects: ['chromium'], files: {} },
      selected: ['tests/a.spec.ts::uno', 'tests/a.spec.ts::dos'],
    })

    const scope = screen.getByTestId('run-scope').textContent ?? ''
    expect(scope).toContain('Proyecto(s) especificado(s): chromium')
    expect(scope).toContain('No se ejecutan: Ninguno')
    expect(scope).not.toContain('Sin definir')
    expect(scope).toContain('Tests seleccionados: 2')
    expect(scope).toContain('Entorno: Por defecto del proyecto')
    expect(scope).toContain('Docker: No')
  })

  it('agrupa los controles en Básico, Entorno y Apps bajo prueba', () => {
    renderControls()
    expect(screen.getByText('Básico')).toBeTruthy()
    expect(screen.getByText('Entorno')).toBeTruthy()
    expect(screen.getByText('Apps bajo prueba')).toBeTruthy()
    // «Básico» visible por defecto: Proyecto/Workers sin plegar.
    expect(screen.getByLabelText('Proyecto')).toBeTruthy()
    expect(screen.getByLabelText('Workers')).toBeTruthy()
    // Footer de acciones fijo (sticky) dentro de la tarjeta.
    const footer = screen
      .getByRole('button', { name: 'Ejecutar tests' })
      .closest('.sticky')
    expect(footer?.className).toContain('bottom-0')
    expect(footer?.className).toContain('backdrop-blur')
    expect(footer?.className).toContain('bg-background/95')
  })

  it('en modo controlado envía workers y Docker del estado elevado en onRun', () => {
    const onRun = vi.fn()
    renderControls({
      tree: { total: 1, projects: ['chromium'], files: {} },
      selected: ['tests/a.spec.ts::uno'],
      onRun,
      value: { ...DEFAULT_RUN_FORM, workers: '3', useDocker: true },
      onChange: vi.fn(),
    })

    fireEvent.click(screen.getByRole('button', { name: 'Ejecutar 1 test' }))
    expect(onRun.mock.calls[0][0]).toMatchObject({
      testIds: ['tests/a.spec.ts::uno'],
      project: 'chromium',
      workers: '3',
      useDocker: true,
    })
  })

  it('buildRunOptions comparte payload entre submit y ejecución unitaria', () => {
    const options = buildRunOptions({
      values: {
        ...DEFAULT_RUN_FORM,
        workers: ' 2 ',
        grep: ' @smoke ',
        useDocker: true,
        paramsText: 'API_URL=https://example.invalid',
      },
      testIds: ['tests/a.spec.ts::uno'],
      projectValue: 'chromium',
      resolvedEnvFile: '',
      resolvedProfileName: '',
      parseParams: () => ({ API_URL: 'https://example.invalid' }),
    })
    expect(options).toMatchObject({
      testIds: ['tests/a.spec.ts::uno'],
      project: 'chromium',
      workers: '2',
      grep: '@smoke',
      useDocker: true,
      params: { API_URL: 'https://example.invalid' },
    })
  })

  it('alterna la pista de selección sin dejar nodos en salida', () => {
    const { rerender, props } = renderControls()
    expect(
      screen.getByText('Sin selección se ejecutarán todos los tests del proyecto.')
    ).toBeTruthy()

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <RunControls {...props} selected={['tests/a.spec.ts::uno']} />
      </QueryClientProvider>
    )
    expect(
      screen.queryByText('Sin selección se ejecutarán todos los tests del proyecto.')
    ).toBeNull()
    expect(screen.getByRole('button', { name: 'Ejecutar 1 test' })).toBeTruthy()
  })
})
