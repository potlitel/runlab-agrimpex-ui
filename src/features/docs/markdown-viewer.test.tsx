import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { testsApi } from '@/lib/api'
import {
  markdownDownloadName,
  resolveMarkdownImagePath,
  safeMarkdownUrlTransform,
} from './markdown-utils'
import { MarkdownViewer } from './markdown-viewer'

const mermaidMock = vi.hoisted(() => ({
  initialize: vi.fn(),
  render: vi.fn(),
}))
const themeMock = vi.hoisted(() => ({
  current: 'light' as 'light' | 'dark',
}))

vi.mock('mermaid', () => ({ default: mermaidMock }))
vi.mock('@/context/theme-provider', () => ({
  useTheme: () => ({
    resolvedTheme: themeMock.current,
    theme: themeMock.current,
    defaultTheme: 'system' as const,
    setTheme: vi.fn(),
    resetTheme: vi.fn(),
  }),
}))

function renderViewer(
  overrides: Partial<React.ComponentProps<typeof MarkdownViewer>> = {}
) {
  return render(
    <MarkdownViewer
      open
      onOpenChange={() => {}}
      content={'# Título\n\nTexto **fuerte** y `código`.\n'}
      name='guia.md'
      {...overrides}
    />
  )
}

beforeEach(() => {
  themeMock.current = 'light'
  mermaidMock.initialize.mockClear()
  mermaidMock.render.mockReset()
  mermaidMock.render.mockResolvedValue({
    svg: '<svg data-testid="mermaid-svg" viewBox="0 0 10 10"></svg>',
    bindFunctions: () => {},
  })
  Object.assign(navigator, {
    clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
  })
  Object.assign(URL, {
    createObjectURL: vi.fn(() => 'blob:mock'),
    revokeObjectURL: vi.fn(),
  })
})

describe('safeMarkdownUrlTransform', () => {
  it('acepta http, https, mailto y rutas relativas', () => {
    expect(safeMarkdownUrlTransform('https://example.com/a')).toBe(
      'https://example.com/a'
    )
    expect(safeMarkdownUrlTransform('http://example.com')).toBe(
      'http://example.com'
    )
    expect(safeMarkdownUrlTransform('mailto:qa@example.com')).toBe(
      'mailto:qa@example.com'
    )
    expect(safeMarkdownUrlTransform('../docs/a.md')).toBe('../docs/a.md')
    expect(safeMarkdownUrlTransform('#ancla')).toBe('#ancla')
  })

  it('rechaza esquemas peligrosos y variantes con mayúsculas', () => {
    for (const url of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      '//evil.example.com/x',
      'https://example.com/\u0000x',
    ]) {
      expect(safeMarkdownUrlTransform(url), url).toBe('')
    }
  })
})

describe('resolveMarkdownImagePath', () => {
  it('resuelve contra la carpeta del documento en los tres orígenes', () => {
    expect(
      resolveMarkdownImagePath('evidencia/listado.png', 'docs/guia/uso.md')
    ).toBe('docs/guia/evidencia/listado.png')
    expect(
      resolveMarkdownImagePath(
        'terminal-inventory-evidence/listado.png',
        'README.md'
      )
    ).toBe('terminal-inventory-evidence/listado.png')
    expect(
      resolveMarkdownImagePath('capturas/a.png', 'markdown/informe.md')
    ).toBe('markdown/capturas/a.png')
  })

  it('normaliza ./, ../ interno, backslashes y %20', () => {
    expect(resolveMarkdownImagePath('./a.png', 'docs/guia/uso.md')).toBe(
      'docs/guia/a.png'
    )
    expect(resolveMarkdownImagePath('../img/a.png', 'docs/guia/uso.md')).toBe(
      'docs/img/a.png'
    )
    expect(
      resolveMarkdownImagePath('evidencia\\listado.png', 'docs/guia/uso.md')
    ).toBe('docs/guia/evidencia/listado.png')
    expect(resolveMarkdownImagePath('mi%20foto.png', 'README.md')).toBe(
      'mi foto.png'
    )
  })

  it('rechaza escapes, absolutas y esquemas', () => {
    for (const [src, doc] of [
      ['../../../secreto.png', 'docs/guia/uso.md'],
      ['../secreto.png', 'README.md'],
      ['/etc/passwd.png', 'README.md'],
      ['//evil.example.com/a.png', 'README.md'],
      ['https://example.com/a.png', 'README.md'],
      ['data:image/png;base64,AAAA', 'README.md'],
      ['javascript:alert(1)', 'README.md'],
      ['C:\\secreto.png', 'README.md'],
      ['', 'README.md'],
    ] as const) {
      expect(resolveMarkdownImagePath(src, doc), src).toBeNull()
    }
  })
})

describe('testsApi.assetUrl', () => {
  it('codifica por segmento sobre la base de la API', () => {
    expect(testsApi.assetUrl('docs/guia/mi foto.png')).toMatch(
      /\/tests\/assets\/docs\/guia\/mi%20foto\.png$/
    )
    expect(
      testsApi.assetUrl('terminal-inventory-evidence/listado.png')
    ).toMatch(/\/tests\/assets\/terminal-inventory-evidence\/listado\.png$/)
  })
})

describe('markdownDownloadName', () => {
  it('conserva .md y sanea rutas, NUL y espacios', () => {
    expect(markdownDownloadName('guia.md')).toBe('guia.md')
    expect(markdownDownloadName('carpeta/guia.MD')).toBe('guia.MD')
    expect(markdownDownloadName('../evil.md')).toBe('evil.md')
    expect(markdownDownloadName('a\u0000b.md')).toBe('ab.md')
    expect(markdownDownloadName('')).toBe('documento.md')
    expect(markdownDownloadName(undefined)).toBe('documento.md')
  })
})

describe('MarkdownViewer', () => {
  it('renderiza encabezados, listas, tablas, código y blockquotes', () => {
    renderViewer({
      content: [
        '# H1',
        '## H2',
        '### H3',
        '#### H4',
        '##### H5',
        '###### H6',
        '',
        '- uno',
        '- dos',
        '',
        '1. primero',
        '2. segundo',
        '',
        '- [ ] pendiente',
        '- [x] hecho',
        '',
        '> cita',
        '',
        '| Col A | Col B |',
        '| --- | --- |',
        '| a | b |',
        '',
        '```ts',
        'const x = 1',
        '```',
        '',
        '~~tachado~~ y **negrita** y *cursiva*',
      ].join('\n'),
    })

    for (const level of [1, 2, 3, 4, 5, 6]) {
      expect(document.querySelector(`.markdown-viewer h${level}`)).toBeTruthy()
    }
    expect(screen.getAllByRole('list').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0)
    expect(screen.getByText('pendiente')).toBeTruthy()
    expect(screen.getAllByRole('checkbox').length).toBe(2)
    expect(screen.getByText('cita')).toBeTruthy()
    expect(screen.getByRole('table')).toBeTruthy()
    expect(screen.getByText('Col A')).toBeTruthy()
    expect(
      [...document.querySelectorAll('pre code')].some(
        (code) => code.textContent === 'const x = 1'
      )
    ).toBe(true)
    expect(document.querySelector('.hljs-keyword')?.textContent).toBe('const')
    expect(screen.getByText('tachado').tagName).toBe('DEL')
  })

  it('no renderiza HTML crudo ni ejecuta scripts', () => {
    renderViewer({
      content:
        '<script>window.__pwned = true</script>\n\n<img src=x onerror="window.__pwned = true">\n\n# Seguro',
    })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Seguro')
    expect(document.querySelector('script')).toBeNull()
    expect(document.querySelector('img[onerror]')).toBeNull()
  })

  it('muestra metadatos y usa — cuando faltan', () => {
    renderViewer({
      size: 2048,
      mtime: '2026-01-02T03:04:05.000Z',
      relativePath: 'guia/uso.md',
    })
    expect(screen.getByText('2.0 KB')).toBeTruthy()
    expect(screen.getAllByText('guia/uso.md').length).toBeGreaterThan(0)
  })

  it('usa — cuando faltan tamaño y fecha', () => {
    renderViewer({ name: 'solo-nombre.md' })
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2)
  })

  it('copia el contenido raw y la ruta', async () => {
    renderViewer({
      relativePath: 'guia/uso.md',
      content: '# Uso\n\n| a | b |\n',
    })
    fireEvent.click(screen.getByRole('button', { name: /Copiar$/ }))
    await vi.waitFor(() =>
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        '# Uso\n\n| a | b |\n'
      )
    )
    fireEvent.click(screen.getByRole('button', { name: /Copiar ruta/ }))
    await vi.waitFor(() =>
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('guia/uso.md')
    )
  })

  it('descarga el contenido como Blob .md', () => {
    renderViewer({ name: 'reporte con espacios.md' })
    fireEvent.click(screen.getByRole('button', { name: /Descargar/ }))
    expect(URL.createObjectURL).toHaveBeenCalled()
  })

  it('muestra error y permite reintentar', () => {
    const onRetry = vi.fn()
    renderViewer({ error: 'No se pudo leer', onRetry })
    expect(screen.getByText('No se pudo leer')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/ }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('muestra el mensaje de documento vacío', () => {
    renderViewer({ content: '   ' })
    expect(screen.getByText('Este documento está vacío.')).toBeTruthy()
  })

  it('cierra el modal con el botón Cerrar', () => {
    const onOpenChange = vi.fn()
    renderViewer({ onOpenChange })
    fireEvent.click(screen.getByRole('button', { name: /Cerrar/ }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('muestra estado de carga', () => {
    renderViewer({ loading: true })
    expect(screen.getByText('Cargando documento…')).toBeTruthy()
  })
})

describe('MarkdownViewer: diagramas Mermaid', () => {
  const mermaidDoc = ['```mermaid', 'flowchart LR', '  A-->B', '```'].join('\n')

  it('renderiza el SVG en lugar del código y no lo envuelve en <pre>', async () => {
    renderViewer({ content: mermaidDoc })
    await vi.waitFor(() =>
      expect(
        document.querySelector('.mermaid-block svg[data-testid="mermaid-svg"]')
      ).toBeTruthy()
    )
    expect(mermaidMock.initialize).toHaveBeenCalledWith(
      expect.objectContaining({
        startOnLoad: false,
        theme: 'default',
        securityLevel: 'strict',
        suppressErrorRendering: true,
      })
    )
    expect(
      [...document.querySelectorAll('pre code')].some((code) =>
        code.textContent?.includes('flowchart')
      )
    ).toBe(false)
    expect(document.querySelector('.mermaid-block')?.closest('pre')).toBeNull()
  })

  it('cae al código fuente cuando el renderizado falla', async () => {
    mermaidMock.render.mockRejectedValueOnce(new Error('parse error'))
    renderViewer({ content: mermaidDoc })
    await vi.waitFor(() =>
      expect(
        document
          .querySelector('.mermaid-block pre code')
          ?.textContent?.includes('flowchart')
      ).toBe(true)
    )
    expect(document.querySelector('.mermaid-block svg')).toBeNull()
  })

  it('no intercepta otros lenguajes', async () => {
    renderViewer({ content: ['```ts', 'const x = 1', '```'].join('\n') })
    await vi.waitFor(() =>
      expect(
        [...document.querySelectorAll('pre code')].some(
          (code) => code.textContent === 'const x = 1'
        )
      ).toBe(true)
    )
    expect(mermaidMock.render).not.toHaveBeenCalled()
    expect(document.querySelector('.mermaid-block')).toBeNull()
  })

  it('re-renderiza al cambiar al tema oscuro', async () => {
    const content = mermaidDoc
    const { rerender } = render(
      <MarkdownViewer
        open
        onOpenChange={() => {}}
        content={content}
        name='diagrama.md'
      />
    )
    await vi.waitFor(() =>
      expect(document.querySelector('.mermaid-block svg')).toBeTruthy()
    )
    const rendersAntes = mermaidMock.render.mock.calls.length

    themeMock.current = 'dark'
    rerender(
      <MarkdownViewer
        open
        onOpenChange={() => {}}
        content={content}
        name='diagrama.md'
      />
    )

    await vi.waitFor(() =>
      expect(mermaidMock.render.mock.calls.length).toBeGreaterThan(rendersAntes)
    )
    expect(mermaidMock.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ theme: 'dark' })
    )
    await vi.waitFor(() =>
      expect(document.querySelector('.mermaid-block svg')).toBeTruthy()
    )
  })
})

describe('MarkdownViewer: imágenes resueltas', () => {
  it('aplica el resolver a las relativas y conserva alt/title y clases', () => {
    const resolveImageUrl = vi.fn((src: string) =>
      src === 'evidencia/listado.png'
        ? 'https://api.test/assets/docs/guia/evidencia/listado.png'
        : undefined
    )
    renderViewer({
      content: '![Listado](evidencia/listado.png "Captura")',
      relativePath: 'docs/guia/uso.md',
      resolveImageUrl,
    })
    const img = screen.getByRole('img')
    expect(img.getAttribute('src')).toBe(
      'https://api.test/assets/docs/guia/evidencia/listado.png'
    )
    expect(img.getAttribute('alt')).toBe('Listado')
    expect(img.getAttribute('title')).toBe('Captura')
    expect(img.getAttribute('loading')).toBe('lazy')
    expect(img.className).toContain('rounded-lg')
    expect(img.className).toContain('shadow-md')
    expect(img.className).toContain('max-w-full')
    expect(img.className).toContain('h-auto')
    expect(resolveImageUrl).toHaveBeenCalledWith('evidencia/listado.png', {
      documentPath: 'docs/guia/uso.md',
    })
  })

  it('deja intactas las URLs externas si el resolver devuelve undefined', () => {
    renderViewer({
      content: '![Foto](https://example.com/a.png)',
      resolveImageUrl: () => undefined,
    })
    expect(screen.getByRole('img').getAttribute('src')).toBe(
      'https://example.com/a.png'
    )
  })

  it('no carga desde el endpoint una ruta que escapa de la raíz', () => {
    renderViewer({
      content: '![x](../../secreto.png)',
      name: 'README.md',
      relativePath: 'README.md',
      resolveImageUrl: (src, { documentPath }) => {
        const resolved = resolveMarkdownImagePath(src, documentPath)
        return resolved ? testsApi.assetUrl(resolved) : undefined
      },
    })
    const src = screen.getByRole('img').getAttribute('src') ?? ''
    expect(src).not.toContain('/tests/assets/')
    expect(src).toBe('../../secreto.png')
  })
})
