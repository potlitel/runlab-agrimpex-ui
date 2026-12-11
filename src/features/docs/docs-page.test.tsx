import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DocsPageView } from './docs-page'

const listMock = vi.fn()
const getContentMock = vi.fn()

vi.mock('@/lib/api', () => ({
  docsApi: {
    list: () => listMock(),
    getContent: (name: string) => getContentMock(name),
  },
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    children,
    ...props
  }: {
    to: string
    children: React.ReactNode
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/components/layout/header', () => ({
  Header: ({ children }: { children: React.ReactNode }) => (
    <header>{children}</header>
  ),
}))
vi.mock('@/components/layout/header-tools', () => ({ HeaderTools: () => null }))
vi.mock('@/components/layout/main', () => ({
  Main: ({ children }: { children: React.ReactNode }) => (
    <main>{children}</main>
  ),
}))
vi.mock('@/components/profile-header-badge', () => ({
  ProfileHeaderBadge: () => null,
}))

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  return render(
    <QueryClientProvider client={client}>
      <DocsPageView profileId='p1' profileName='Perfil QA' />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  listMock.mockReset()
  getContentMock.mockReset()
})

describe('DocsPageView', () => {
  it('lista documentos recursivos con nombre, ruta y tamaño', async () => {
    listMock.mockResolvedValue({
      status: 'ok',
      source: 'autodetected',
      docsPath: '',
      rootRelative: 'docs',
      markdownCount: 2,
      files: [
        {
          name: 'README.md',
          path: 'README.md',
          relativePath: 'README.md',
          size: 100,
          mtime: '2026-01-01T00:00:00.000Z',
        },
        {
          name: 'uso.md',
          path: 'guia/uso.md',
          relativePath: 'guia/uso.md',
          size: 2048,
          mtime: '2026-01-02T00:00:00.000Z',
        },
      ],
    })
    renderPage()

    await screen.findByText('guia/uso.md')
    expect(screen.getAllByText('README.md').length).toBeGreaterThan(0)
    expect(screen.getAllByText('guia/uso.md').length).toBeGreaterThan(0)
    expect(screen.getByText('2.0 KB')).toBeTruthy()
    expect(screen.getByText('2')).toBeTruthy()
    expect(screen.getByText('autodetected')).toBeTruthy()
  })

  it('filtra por nombre y ruta sin distinguir mayúsculas', async () => {
    listMock.mockResolvedValue({
      status: 'ok',
      files: [
        {
          name: 'README.md',
          path: 'README.md',
          relativePath: 'README.md',
          size: 1,
          mtime: '2026-01-01T00:00:00.000Z',
        },
        {
          name: 'uso.md',
          path: 'guia/uso.md',
          relativePath: 'guia/uso.md',
          size: 1,
          mtime: '2026-01-01T00:00:00.000Z',
        },
      ],
    })
    renderPage()
    await screen.findAllByText('README.md')
    fireEvent.change(screen.getByLabelText('Filtrar documentos'), {
      target: { value: 'GUIA' },
    })
    expect(screen.queryAllByText('README.md')).toHaveLength(0)
    expect(screen.getAllByText('uso.md').length).toBeGreaterThan(0)
    fireEvent.change(screen.getByLabelText('Filtrar documentos'), {
      target: { value: 'nada' },
    })
    expect(screen.getByText('Sin resultados')).toBeTruthy()
  })

  it('abre el visor con el contenido Markdown', async () => {
    listMock.mockResolvedValue({
      status: 'ok',
      docsPath: 'docs',
      files: [
        {
          name: 'uso.md',
          path: 'guia/uso.md',
          relativePath: 'guia/uso.md',
          size: 10,
          mtime: '2026-01-01T00:00:00.000Z',
        },
      ],
    })
    getContentMock.mockResolvedValue({
      content: '# Guía de uso',
      name: 'uso.md',
      path: 'guia/uso.md',
      relativePath: 'guia/uso.md',
      size: 10,
      mtime: '2026-01-01T00:00:00.000Z',
      source: 'autodetected',
      encoding: 'utf-8',
    })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /uso\.md/ }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Guía de uso' })
    ).toBeTruthy()
    expect(getContentMock).toHaveBeenCalledWith('guia/uso.md')
  })

  it('muestra la guía de configuración cuando falta la carpeta docs', async () => {
    listMock.mockResolvedValue({
      status: 'docs-root-missing',
      error: 'docs-root-missing',
      message: 'La carpeta de documentación no existe.',
      files: [],
    })
    renderPage()
    expect(
      await screen.findByText('No existe la carpeta de documentación')
    ).toBeTruthy()
    expect(screen.getByText(/Crea una carpeta docs\//)).toBeTruthy()
  })

  it('muestra el error de red con reintento', async () => {
    listMock.mockRejectedValue(new Error('Fallo de red'))
    renderPage()
    expect(
      await screen.findByText('No se pudo cargar la documentación')
    ).toBeTruthy()
    expect(screen.getByText('Fallo de red')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Reintentar/ })).toBeTruthy()
  })
})
