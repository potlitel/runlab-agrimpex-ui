import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReportListItem } from '@/types/contract'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ReportsList } from './reports-list'

const getMock = vi.fn()

vi.mock('@/lib/api', () => ({
  api: { get: (...args: unknown[]) => getMock(...args) },
  reportsApi: {
    assetUrl: (id: string, assetPath: string) =>
      `/api/reports/${id}/assets/${assetPath}`,
    downloadJsonUrl: (id: string) => `/api/reports/${id}/download/json`,
    downloadHtmlUrl: (id: string) => `/api/reports/${id}/download/html`,
  },
}))

function report(overrides: Partial<ReportListItem> = {}): ReportListItem {
  return {
    id: 'r1',
    timestamp: '2026-01-01T00:00:00.000Z',
    summary: { total: 1, passed: 1, failed: 0, duration: 1.2 },
    ...overrides,
  }
}

function renderList(reports: ReportListItem[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  return render(
    <QueryClientProvider client={client}>
      <ReportsList
        reports={reports}
        loading={false}
        error={null}
        profileName='QA'
        onSelect={() => {}}
      />
    </QueryClientProvider>
  )
}

describe('ReportsList — reporte Markdown', () => {
  it('no muestra acciones MD cuando el reporte no tiene .md', () => {
    renderList([report()])
    expect(
      screen.queryByRole('button', { name: /Ver Reporte \(MD\)/ })
    ).toBeNull()
    expect(screen.queryByText('Descargar MD')).toBeNull()
  })

  it('muestra Ver Reporte (MD) cuando hay markdownReport y abre el visor', async () => {
    getMock.mockResolvedValue('# Reporte de pruebas\n\nTodo **OK**')
    renderList([
      report({
        markdownReport: {
          name: 'reporte.md',
          assetPath: 'markdown/reporte.md',
          size: 30,
          mtime: '2026-01-01T00:00:00.000Z',
          source: 'configured',
        },
      }),
    ])

    const button = screen.getByRole('button', { name: /Ver Reporte \(MD\)/ })
    expect(button).toBeTruthy()
    fireEvent.click(button)

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Reporte de pruebas',
      })
    ).toBeTruthy()
    expect(getMock).toHaveBeenCalledWith(
      '/api/reports/r1/assets/markdown/reporte.md',
      {
        responseType: 'text',
      }
    )
  })

  it('acepta markdownReportPath y summary.markdownReportPath', () => {
    renderList([
      report({ markdownReportPath: 'markdown/desde-path.md' }),
      report({
        id: 'r2',
        summary: {
          total: 1,
          passed: 1,
          failed: 0,
          markdownReportPath: 'markdown/desde-summary.md',
        },
      }),
    ])
    expect(
      screen.getAllByRole('button', { name: /Ver Reporte \(MD\)/ })
    ).toHaveLength(2)
  })

  it('ignora rutas que no son .md', () => {
    renderList([
      report({ markdownReportPath: 'markdown/reporte.txt' }),
      report({ id: 'r2', markdownReportPath: '../secreto.md' }),
    ])
    expect(
      screen.queryByRole('button', { name: /Ver Reporte \(MD\)/ })
    ).toBeNull()
  })
})
