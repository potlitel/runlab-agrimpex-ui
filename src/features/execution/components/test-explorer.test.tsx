import type { ReactNode } from 'react'
import type { TestTree } from '@/types/contract'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MotionConfig } from 'motion/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { TestExplorer } from './test-explorer'

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

vi.mock('./test-file-dialog', () => ({
  TestFileDialog: ({ file }: { file: string | null }) =>
    file ? <div data-testid='file-dialog'>{file}</div> : null,
}))

const tree: TestTree = {
  total: 3,
  projects: ['chromium'],
  files: {
    'tests/a.spec.ts': ['tests/a.spec.ts::uno', 'tests/a.spec.ts::dos'],
    'tests/b.spec.ts': ['tests/b.spec.ts::tres'],
  },
  descriptions: {
    'tests/a.spec.ts::uno':
      'Describe: la carga del catálogo. Prepara: se solicita sin filtro. Verifica: el texto completo aparece bajo el título.',
    'tests/a.spec.ts::dos':
      'Describe: la selección de tests. Prepara: se marca un test del archivo A. Verifica: el contador de seleccionados se actualiza.',
    'tests/b.spec.ts::tres':
      'Describe: la búsqueda avanzada. Prepara: se consulta el término ortopedia. Verifica: el test Tres permanece visible.',
  },
}

type Props = React.ComponentProps<typeof TestExplorer>

function withSkippedAnimations(node: ReactNode) {
  return <MotionConfig skipAnimations>{node}</MotionConfig>
}

function renderExplorer(overrides: Partial<Props> = {}) {
  const props: Props = {
    tree,
    loading: false,
    error: null,
    selected: [],
    onToggleTest: vi.fn(),
    onToggleFile: vi.fn(),
    onClear: vi.fn(),
    onRefresh: vi.fn(),
    projectConfigured: true,
    ...overrides,
  }
  return {
    props,
    ...render(withSkippedAnimations(<TestExplorer {...props} />)),
  }
}

describe('TestExplorer', () => {
  it('alterna entre error, carga y contenido con el estado final visible', () => {
    const first = renderExplorer({ error: 'boom' })
    expect(screen.getByText('No se pudo cargar el catálogo')).toBeTruthy()
    expect(screen.getByText('boom')).toBeTruthy()
    first.unmount()

    renderExplorer({ tree: undefined, loading: true })
    expect(screen.getByText('Cargando catálogo de tests…')).toBeTruthy()
    cleanup()

    renderExplorer()
    expect(screen.getByText('tests/a.spec.ts')).toBeTruthy()
    expect(screen.getByText('uno')).toBeTruthy()
    expect(screen.queryByText('boom')).toBeNull()
  })

  it('muestra un estado de carga informativo y mantiene fijo el header del archivo', () => {
    const loading = renderExplorer({
      tree: undefined,
      loading: true,
      collecting: true,
    })
    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.getByText('Recolectando specs del proyecto…')).toBeTruthy()
    loading.unmount()

    renderExplorer()
    const fileCheckbox = screen.getByLabelText(
      'Seleccionar archivo tests/a.spec.ts'
    )
    expect(fileCheckbox.closest('div.sticky')).toBeTruthy()
    expect(screen.getByText('2')).toBeTruthy()
  })

  it('muestra el proyecto resuelto en el estado de carga del catálogo', () => {
    renderExplorer({
      tree: { ...tree, files: {}, total: 0, projects: ['chromium'] },
      loading: true,
      collecting: true,
    })
    expect(screen.getByText(/Proyecto resuelto: chromium/)).toBeTruthy()
    expect(screen.getByText(/resto de la interfaz sigue disponible/)).toBeTruthy()
  })

  it('filtra la lista existente sin perder el contenido final', () => {
    renderExplorer()
    const search = screen.getByPlaceholderText(
      'Buscar test, archivo o descripción…'
    )

    fireEvent.change(search, { target: { value: 'tres' } })
    expect(screen.getByText('tres')).toBeTruthy()
    expect(screen.queryByText('uno')).toBeNull()

    fireEvent.change(search, { target: { value: '' } })
    expect(screen.getByText('uno')).toBeTruthy()
    expect(screen.getByText('3 tests visibles · 2 archivos')).toBeTruthy()
  })

  it('muestra la descripción completa con y sin filtro', () => {
    renderExplorer()
    const description = tree.descriptions?.['tests/a.spec.ts::dos']
    expect(description).toBeTruthy()
    expect(screen.getByText(description as string)).toBeTruthy()

    const search = screen.getByPlaceholderText(
      'Buscar test, archivo o descripción…'
    )
    fireEvent.change(search, { target: { value: 'tres' } })
    expect(
      screen.getByText(tree.descriptions?.['tests/b.spec.ts::tres'] as string)
    ).toBeTruthy()
    expect(screen.queryByText(description as string)).toBeNull()
  })

  it('busca por descripción y actualiza el contador de visibles', () => {
    renderExplorer()
    const search = screen.getByPlaceholderText(
      'Buscar test, archivo o descripción…'
    )

    fireEvent.change(search, { target: { value: 'ortopedia' } })
    expect(screen.getByText('tres')).toBeTruthy()
    expect(screen.queryByText('uno')).toBeNull()
    expect(screen.getByText(/1 visibles/)).toBeTruthy()

    fireEvent.change(search, { target: { value: 'no-existe' } })
    expect(
      screen.getByText('No hay tests para mostrar con el estado actual.')
    ).toBeTruthy()
    expect(screen.getByText(/0 visibles/)).toBeTruthy()
  })

  it('muestra «Sin descripción» cuando el catálogo no trae el texto', () => {
    renderExplorer({ tree: { ...tree, descriptions: {} } })
    expect(screen.getAllByText('Sin descripción')).toHaveLength(3)
    expect(screen.getByText('tres')).toBeTruthy()
  })

  it('renderiza el catálogo por lotes y carga más filas bajo demanda', async () => {
    const manyFiles = Object.fromEntries(
      Array.from({ length: 40 }, (_, file) => [
        `tests/f${file}.spec.ts`,
        Array.from(
          { length: 10 },
          (_, test) => `tests/f${file}.spec.ts::t${test}`
        ),
      ])
    )
    renderExplorer({
      tree: { total: 400, projects: ['chromium'], files: manyFiles },
    })

    const rows = () =>
      screen.getAllByRole('checkbox', { name: /^Seleccionar tests\/.*::/ })
    expect(rows()).toHaveLength(150)
    expect(screen.getByText('Mostrando 150 de 400')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar más' }))
    await waitFor(() => expect(rows()).toHaveLength(300))
    expect(screen.getByText('Mostrando 300 de 400')).toBeTruthy()
  })

  it('muestra el total y el contador de selección en su valor final', () => {
    const first = renderExplorer({ selected: ['tests/a.spec.ts::uno'] })
    expect(screen.getByText('3')).toBeTruthy()
    expect(
      screen.getByText('seleccionados').parentElement?.textContent
    ).toContain('1')
    first.unmount()

    renderExplorer()
    expect(screen.getByText(/Sin selección/)).toBeTruthy()
    expect(screen.queryByText('seleccionados')).toBeNull()
  })

  it('muestra badges de proyecto y filtra el catálogo por proyecto', () => {
    const projectTree: TestTree = {
      total: 2,
      projects: ['chromium', 'logistic'],
      files: {
        'tests/a.spec.ts': [
          'tests/a.spec.ts::chromium › uno',
          'tests/a.spec.ts::logistic › uno',
        ],
      },
      descriptions: {},
      testProjects: {
        'tests/a.spec.ts::chromium › uno': ['chromium'],
        'tests/a.spec.ts::logistic › uno': ['logistic'],
      },
    }

    renderExplorer({ tree: projectTree })
    expect(screen.getByText('chromium › uno')).toBeTruthy()
    expect(screen.getByText('logistic › uno')).toBeTruthy()
    expect(screen.getAllByText('chromium').length).toBeGreaterThan(0)
    expect(screen.getAllByText('logistic').length).toBeGreaterThan(0)

    const filter = screen.getByLabelText('Filtrar por proyecto Playwright')
    fireEvent.click(filter)
    fireEvent.click(screen.getByRole('option', { name: 'logistic' }))

    expect(screen.queryByText('chromium › uno')).toBeNull()
    expect(screen.getByText('logistic › uno')).toBeTruthy()
    expect(screen.getByText(/1 visibles/)).toBeTruthy()
  })

  it('trunca la descripción a una línea dentro de la guía jerárquica del archivo', () => {
    renderExplorer()
    const description = tree.descriptions?.['tests/a.spec.ts::dos'] as string
    const element = screen.getByText(description)
    expect(element.className).toContain('truncate')
    expect(element.closest('.border-l')).toBeTruthy()
  })

  it('«Play» ejecuta solo ese test sin cambiar la selección y la acción es focable', () => {
    const onRunTest = vi.fn()
    const onToggleTest = vi.fn()
    renderExplorer({ onRunTest, onToggleTest })

    const play = screen.getByRole('button', {
      name: 'Ejecutar solo tests/a.spec.ts::uno',
    })
    expect(play.closest('span')?.className).toContain(
      'group-focus-within:opacity-100'
    )
    fireEvent.click(play)
    expect(onRunTest).toHaveBeenCalledWith('tests/a.spec.ts::uno')
    expect(onToggleTest).not.toHaveBeenCalled()
  })

  it('el tooltip de descripción tiene header, body acotado y footer de proyecto', async () => {
    const tooltipTree: TestTree = {
      ...tree,
      files: { 'tests/a.spec.ts': ['tests/a.spec.ts::uno'] },
      descriptions: {
        'tests/a.spec.ts::uno':
          'Descripción muy larga '.repeat(30).trim(),
      },
      testProjects: { 'tests/a.spec.ts::uno': ['chromium'] },
    }
    renderExplorer({ tree: tooltipTree })

    const description = tooltipTree.descriptions?.['tests/a.spec.ts::uno'] as string
    const trigger = screen.getByText(description)
    fireEvent.focus(trigger)

    const occurrences = await screen.findAllByText(description)
    expect(occurrences).toHaveLength(2)
    const content = occurrences[1].closest('[data-slot="tooltip-content"]')
    expect(content?.className).toContain('max-w-sm')
    expect(content?.className).toContain('bg-popover')
    expect(content?.className).toContain('p-3')
    // Header con el nombre del test y borde inferior.
    const headerName = occurrences[1]
      .closest('[data-slot="tooltip-content"]')
      ?.querySelector('.border-b')
    expect(headerName?.textContent).toContain('uno')
    // Footer con el proyecto y borde superior.
    const footer = occurrences[1]
      .closest('[data-slot="tooltip-content"]')
      ?.querySelector('.border-t')
    expect(footer?.textContent).toContain('chromium')
  })

  it('«Eye» de la fila abre el archivo sin desmarcar el test', () => {
    const onToggleTest = vi.fn()
    renderExplorer({ onToggleTest })

    const viewButtons = screen.getAllByRole('button', {
      name: 'Ver contenido de tests/a.spec.ts',
    })
    // 1 en la cabecera del archivo + 1 por cada test (2) del archivo.
    expect(viewButtons).toHaveLength(3)
    fireEvent.click(viewButtons[1])
    expect(screen.getByTestId('file-dialog').textContent).toContain(
      'tests/a.spec.ts'
    )
    expect(onToggleTest).not.toHaveBeenCalled()
  })
})
