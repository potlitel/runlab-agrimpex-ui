import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TestsPage } from './tests-page'

const mocks = vi.hoisted(() => ({
  execution: {} as Record<string, unknown>,
  toastError: vi.fn(),
}))

vi.mock('sonner', () => ({
  toast: { error: mocks.toastError },
}))

vi.mock('@/lib/api', () => ({
  envApi: { files: vi.fn().mockResolvedValue({ files: [] }) },
  profilesApi: { list: vi.fn().mockResolvedValue({}) },
}))

vi.mock('@/stores/profileStore', () => ({
  useProfileStore: (
    selector: (state: {
      activeProfileId: string | null
      profiles: Array<{ id: string; name: string }>
    }) => unknown
  ) =>
    selector({
      activeProfileId: 'profile-1',
      profiles: [{ id: 'profile-1', name: 'QA' }],
    }),
}))

vi.mock('@/components/layout/header', () => ({
  Header: ({ children }: { children: ReactNode }) => (
    <header>{children}</header>
  ),
}))
vi.mock('@/components/layout/header-tools', () => ({
  HeaderTools: () => <div />,
}))
vi.mock('@/components/profile-header-badge', () => ({
  ProfileHeaderBadge: () => <div />,
}))
vi.mock('@/components/layout/main', () => ({
  Main: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}))

vi.mock('./use-execution', () => ({
  useExecution: () => mocks.execution,
}))

vi.mock('./components/project-context', () => ({
  useProjectConfig: () => ({ data: undefined }),
  contextFrom: () => ({ configured: false }),
}))

vi.mock('./components/project-context-card', () => ({
  ProjectContextCard: () => <div>Contexto de proyecto</div>,
}))
vi.mock('./components/test-explorer', () => ({
  TestExplorer: ({
    onRunTest,
  }: {
    onRunTest?: (id: string) => void
  }) => (
    <div>
      Explorador de tests
      {onRunTest && (
        <button
          type='button'
          onClick={() => onRunTest('tests/a.spec.ts::uno')}
        >
          Ejecutar solo uno
        </button>
      )}
    </div>
  ),
}))
vi.mock('./components/run-controls', () => ({
  DEFAULT_RUN_FORM: {
    grep: '',
    workers: '',
    envSource: 'none',
    envFile: '',
    profileName: '',
    useDocker: false,
    waitForApps: false,
    requireApps: false,
    autoStartApps: false,
    paramsText: '',
  },
  resolveRunProject: (projects: string[], preferred?: string) =>
    preferred && projects.includes(preferred)
      ? preferred
      : projects.length === 1
        ? projects[0]
        : '',
  buildRunOptions: (args: {
    values: { workers: string; useDocker: boolean }
    testIds: string[]
    projectValue: string
  }) => ({
    testIds: args.testIds,
    project: args.projectValue,
    workers: args.values.workers || undefined,
    useDocker: args.values.useDocker,
  }),
  RunControls: ({
    value,
    onChange,
  }: {
    value?: { workers: string }
    onChange?: (next: never) => void
  }) => (
    <div>
      Controles de corrida
      <label>
        Workers (mock)
        <input
          aria-label='Workers (mock)'
          value={value?.workers ?? ''}
          onChange={(event) =>
            onChange?.({
              ...(value as object),
              workers: event.target.value,
            } as never)
          }
        />
      </label>
    </div>
  ),
}))
vi.mock('./components/execution-console', () => ({
  ExecutionConsole: () => <div>Consola de ejecución</div>,
}))
vi.mock('./components/results-table', () => ({
  ResultsTable: () => <div>Resultados por test</div>,
}))
vi.mock('./components/test-file-dialog', () => ({
  TestFileDialog: () => null,
}))

const baseExecution = {
  tree: undefined,
  loading: false,
  error: null,
  selected: [],
  running: false,
  runPending: false,
  abortPending: false,
  logs: [],
  progress: { current: 0, total: 0, percentage: 0 },
  summary: null,
  summaryPartial: false,
  passRate: 0,
  results: {},
  reportId: null,
  toggleTest: vi.fn(),
  toggleFile: vi.fn(),
  clearSelection: vi.fn(),
  refresh: vi.fn(),
  run: vi.fn(),
  abort: vi.fn(),
  parseParams: vi.fn(() => ({})),
  clearLogs: vi.fn(),
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.execution = { ...baseExecution }
})

function renderPage() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <TestsPage />
    </QueryClientProvider>
  )
}

describe('TestsPage', () => {
  it('mantiene visibles las secciones tras la entrada escalonada', () => {
    renderPage()

    expect(screen.getByText('Contexto de proyecto')).toBeTruthy()
    expect(screen.getByText('Explorador de tests')).toBeTruthy()
    expect(screen.getByText('Controles de corrida')).toBeTruthy()
    expect(screen.getByText('Consola de ejecución')).toBeTruthy()
    expect(screen.getByText('Resultados por test')).toBeTruthy()
  })

  it('muestra el badge de ejecución solo mientras la corrida está en curso', () => {
    mocks.execution = { ...baseExecution, running: true }
    const { unmount } = renderPage()
    expect(screen.getByText('En ejecución')).toBeTruthy()
    unmount()

    mocks.execution = { ...baseExecution, running: false }
    renderPage()
    expect(screen.queryByText('En ejecución')).toBeNull()
  })

  it('«Play» de un test ejecuta solo ese test con la configuración vigente', () => {
    const run = vi.fn()
    mocks.execution = {
      ...baseExecution,
      run,
      tree: {
        total: 1,
        projects: ['chromium'],
        files: { 'tests/a.spec.ts': ['tests/a.spec.ts::uno'] },
        testProjects: { 'tests/a.spec.ts::uno': ['chromium'] },
      },
    }
    renderPage()

    fireEvent.change(screen.getByLabelText('Workers (mock)'), {
      target: { value: '3' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Ejecutar solo uno' })
    )

    expect(run).toHaveBeenCalledOnce()
    expect(run.mock.calls[0][0]).toMatchObject({
      testIds: ['tests/a.spec.ts::uno'],
      project: 'chromium',
      workers: '3',
    })
  })

  it('«Play» no ejecuta si el test no pertenece al proyecto vigente', () => {
    const run = vi.fn()
    mocks.execution = {
      ...baseExecution,
      run,
      tree: {
        total: 1,
        projects: ['chromium'],
        files: { 'tests/a.spec.ts': ['tests/a.spec.ts::uno'] },
        testProjects: { 'tests/a.spec.ts::uno': ['firefox'] },
      },
    }
    renderPage()

    fireEvent.click(
      screen.getByRole('button', { name: 'Ejecutar solo uno' })
    )

    expect(run).not.toHaveBeenCalled()
    expect(mocks.toastError).toHaveBeenCalled()
  })
})
