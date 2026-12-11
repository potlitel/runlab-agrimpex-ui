import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  downloadReportMarkdown,
  getReportMarkdown,
  normalizeMarkdownAssetPath,
  reportMarkdownDownloadName,
  reportMarkdownUrl,
} from './markdown-report'

const getMock = vi.fn()
const assetUrlMock = vi.fn(
  (id: string, assetPath: string) =>
    `/api/reports/${id}/assets/${assetPath
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/')}`
)

vi.mock('@/lib/api', () => ({
  api: { get: (...args: unknown[]) => getMock(...args) },
  reportsApi: {
    assetUrl: (...args: [string, string]) => assetUrlMock(...args),
  },
}))

beforeEach(() => {
  Object.assign(URL, {
    createObjectURL: vi.fn(() => 'blob:mock'),
    revokeObjectURL: vi.fn(),
  })
})

afterEach(() => {
  getMock.mockReset()
  assetUrlMock.mockClear()
})

describe('getReportMarkdown', () => {
  it('lee el contrato canónico markdownReport', () => {
    const md = getReportMarkdown({
      id: 'r1',
      summary: { total: 1, passed: 1, failed: 0 },
      markdownReport: {
        name: 'reporte.md',
        assetPath: 'markdown/reporte.md',
        size: 12,
        mtime: '2026-01-01T00:00:00.000Z',
        source: 'configured',
      },
    })
    expect(md?.assetPath).toBe('markdown/reporte.md')
    expect(md?.name).toBe('reporte.md')
    expect(md?.size).toBe(12)
  })

  it('lee markdownReportPath y los alias de summary', () => {
    expect(
      getReportMarkdown({ markdownReportPath: 'markdown/x.md' })?.assetPath
    ).toBe('markdown/x.md')
    expect(
      getReportMarkdown({
        summary: {
          total: 0,
          passed: 0,
          failed: 0,
          markdownReportPath: 'markdown/y.md',
          markdownReportName: 'y.md',
        },
      })?.assetPath
    ).toBe('markdown/y.md')
    expect(
      getReportMarkdown({ reportMarkdown: 'markdown/z.md' })?.assetPath
    ).toBe('markdown/z.md')
    expect(getReportMarkdown({ markdown: 'markdown/w.md' })?.assetPath).toBe(
      'markdown/w.md'
    )
  })

  it('busca en detail y report anidados', () => {
    expect(
      getReportMarkdown({ detail: { markdownReportPath: 'markdown/d.md' } })
        ?.assetPath
    ).toBe('markdown/d.md')
    expect(
      getReportMarkdown({ report: { markdownReportPath: 'markdown/r.md' } })
        ?.assetPath
    ).toBe('markdown/r.md')
  })

  it('sólo acepta .md case-insensitive y descarta otros formatos', () => {
    expect(
      getReportMarkdown({ markdownReportPath: 'markdown/REPORTE.MD' })
        ?.assetPath
    ).toBe('markdown/REPORTE.MD')
    for (const bad of [
      'a.txt',
      'a.html',
      'a.json',
      'a.pdf',
      'a.png',
      'a.jpg',
      'a.jpeg',
      'a.gif',
      'a.webp',
      'a.zip',
      'a.svg',
      'a.mdx',
      'a.markdown',
      '',
    ]) {
      expect(getReportMarkdown({ markdownReportPath: bad }), bad).toBeNull()
    }
  })

  it('rechaza traversal, NUL, esquemas peligrosos y unidades Windows', () => {
    for (const bad of [
      '../x.md',
      'markdown/../../x.md',
      'x\u0000.md',
      'javascript:alert(1).md',
      'data:text/markdown,x.md',
      'C:/tmp/x.md',
      'C:\\tmp\\x.md',
    ]) {
      expect(normalizeMarkdownAssetPath(bad), bad).toBeNull()
    }
  })

  it('devuelve null cuando no hay reporte Markdown', () => {
    expect(getReportMarkdown(null)).toBeNull()
    expect(getReportMarkdown({})).toBeNull()
    expect(
      getReportMarkdown({ summary: { total: 0, passed: 0, failed: 0 } })
    ).toBeNull()
  })
})

describe('reportMarkdownUrl', () => {
  it('delega en reportsApi.assetUrl con la ruta normalizada', () => {
    expect(reportMarkdownUrl('r1', { assetPath: 'markdown/reporte.md' })).toBe(
      '/api/reports/r1/assets/markdown/reporte.md'
    )
    expect(assetUrlMock).toHaveBeenCalledWith('r1', 'markdown/reporte.md')
  })

  it('normaliza segmentos y prefijos', () => {
    expect(normalizeMarkdownAssetPath('/markdown/x.md')).toBe('markdown/x.md')
    expect(normalizeMarkdownAssetPath('assets\\markdown\\x.md')).toBe(
      'assets/markdown/x.md'
    )
    expect(normalizeMarkdownAssetPath('markdown//x.md')).toBe('markdown/x.md')
    expect(reportMarkdownUrl('r1', 'x.md')).toBe('/api/reports/r1/assets/x.md')
  })

  it('no genera URL sin reportId o sin .md válido', () => {
    expect(reportMarkdownUrl(null, 'markdown/x.md')).toBeNull()
    expect(reportMarkdownUrl('r1', 'x.txt')).toBeNull()
    expect(reportMarkdownUrl('r1', '../x.md')).toBeNull()
  })
})

describe('descarga', () => {
  it('descarga el Blob con nombre saneado', async () => {
    getMock.mockResolvedValue(new Blob(['# hola'], { type: 'text/markdown' }))
    const click = vi.fn()
    const originalCreate = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = originalCreate(tag)
      if (tag === 'a') el.click = click
      return el
    })

    await downloadReportMarkdown('r1', {
      assetPath: 'markdown/reporte con espacios.md',
      name: 'reporte en vivo.md',
    })

    expect(getMock).toHaveBeenCalledWith(
      '/api/reports/r1/assets/markdown/reporte%20con%20espacios.md',
      {
        responseType: 'blob',
      }
    )
    expect(click).toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('reportMarkdownDownloadName sanea y garantiza .md', () => {
    expect(reportMarkdownDownloadName({ name: 'x.md' })).toBe('x.md')
    expect(reportMarkdownDownloadName({ name: '../x.md' })).toBe('x.md')
    expect(reportMarkdownDownloadName({ name: 'sin-extension' })).toBe(
      'sin-extension.md'
    )
    expect(reportMarkdownDownloadName(null)).toBe('reporte.md')
  })
})
