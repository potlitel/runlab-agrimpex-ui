import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProjectContextCard } from './project-context-card'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  getFile: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
  configApi: { get: mocks.get },
  testsApi: { getFile: mocks.getFile },
}))

vi.mock('@/features/docs', () => ({
  MarkdownViewer: ({
    open,
    content,
    title,
  }: {
    open: boolean
    content?: string
    title?: string
  }) =>
    open ? (
      <div data-testid='readme-viewer'>
        {title}: {content}
      </div>
    ) : null,
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))

function renderCard(options = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ProjectContextCard profileId='profile-1' compact {...options} />
    </QueryClientProvider>
  )
}

describe('ProjectContextCard (compact)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.get.mockResolvedValue({
      projectPath: '/proyectos/qa',
      playwrightCmd: 'npx playwright test',
      projectFeatures: {
        mcp: { detected: true, signals: ['@playwright/mcp'] },
      },
    })
  })

  it('muestra proyecto, MCP, entorno y opciones guardadas de la corrida', async () => {
    renderCard({
      lastRunOptions: {
        envFile: 'staging.env',
        useDocker: true,
        workers: 4,
        grep: 'checkout',
        paramsCount: 2,
      },
    })

    expect(await screen.findByText('/proyectos/qa')).toBeTruthy()
    expect(screen.getByText('MCP detectado')).toBeTruthy()
    expect(screen.getByText('staging.env')).toBeTruthy()
    expect(screen.getByText('checkout')).toBeTruthy()
    expect(screen.getByText('4')).toBeTruthy()
    expect(screen.getByText('2')).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'Ir a Tests' }).getAttribute('href')
    ).toBe('/tests')
  })

  it('omite datos desconocidos en corridas heredadas', async () => {
    renderCard()

    expect(await screen.findByText('/proyectos/qa')).toBeTruthy()
    expect(screen.getAllByText('No registrado').length).toBeGreaterThan(0)
    expect(screen.getByText('No registrado en esta corrida')).toBeTruthy()
  })

  it('ofrece configurar el proyecto cuando no hay ruta registrada', async () => {
    mocks.get.mockResolvedValue({ projectPath: '' })
    renderCard()

    expect(
      (await screen.findAllByText('Proyecto sin configurar')).length
    ).toBeGreaterThan(0)
    expect(screen.getByText(/Configura la ruta del proyecto/)).toBeTruthy()
    const configure = screen.getByRole('link', { name: 'Configurar Proyecto' })
    expect(configure.getAttribute('href')).toBe('/settings')
    expect(configure.querySelector('svg')).not.toBeNull()
    expect(screen.getAllByText('No registrado').length).toBeGreaterThan(0)
  })

  it('ofrece reintento y acceso a Ajustes cuando falla la configuración', async () => {
    mocks.get.mockRejectedValue(new Error('Config no disponible'))
    renderCard()

    expect(await screen.findByText('Config no disponible')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'Ir a Ajustes' }).getAttribute('href')
    ).toBe('/settings')

    mocks.get.mockResolvedValue({ projectPath: '/proyectos/qa' })
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() =>
      expect(screen.queryByText('Config no disponible')).toBeNull()
    )
  })
})

describe('ProjectContextCard (variante /tests)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.get.mockResolvedValue({
      projectPath: '/proyectos/qa',
      playwrightCmd: 'npx playwright test',
      projectFeatures: {
        mcp: {
          detected: true,
          signals: ['config.opencode.json', 'server:playwright', 'extra.json'],
        },
      },
    })
    mocks.getFile.mockResolvedValue({
      content: '# Proyecto QA\nContenido del README.',
      path: '/proyectos/qa/README.md',
      size: 32,
    })
  })

  it('no consulta el README cuando el proyecto no está configurado', async () => {
    mocks.get.mockResolvedValue({ projectPath: '' })
    renderCard({ compact: false })

    expect(
      await screen.findByText(/Configura la ruta del proyecto/)
    ).toBeTruthy()
    expect(mocks.getFile).not.toHaveBeenCalled()
    const button = screen.getByRole('button', { name: 'Ver README' })
    expect(button.hasAttribute('disabled')).toBe(true)
  })

  it('abre el visor con el contenido del README cuando existe', async () => {
    renderCard({ compact: false })

    await screen.findByRole('button', { name: 'Ver README' })
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Ver README' }).hasAttribute('disabled')
      ).toBe(false)
    )
    expect(mocks.getFile).toHaveBeenCalledWith('README.md')

    fireEvent.click(screen.getByRole('button', { name: 'Ver README' }))
    expect(await screen.findByTestId('readme-viewer')).toBeTruthy()
    expect(screen.getByTestId('readme-viewer').textContent).toContain(
      'Contenido del README.'
    )
    // Sin segunda petición al abrir: el contenido viene del probe cacheado.
    expect(mocks.getFile).toHaveBeenCalledOnce()
  })

  it('deshabilita «Ver README» cuando el probe falla y no lo anuncia durante la carga', async () => {
    mocks.getFile.mockRejectedValue(new Error('Archivo no encontrado'))
    renderCard({ compact: false })

    const button = await screen.findByRole('button', { name: 'Ver README' })
    await waitFor(() =>
      expect(button.hasAttribute('disabled')).toBe(true)
    )
    await waitFor(() => expect(mocks.getFile).toHaveBeenCalledWith('README.md'))
  })

  it('muestra las señales MCP como badges conservando la lista en el tooltip', async () => {
    renderCard({ compact: false })

    expect(await screen.findByText('config.opencode.json')).toBeTruthy()
    expect(screen.getByText('server:playwright')).toBeTruthy()
    expect(screen.getByText('+1')).toBeTruthy()
    const signalsGroup = screen
      .getByText('config.opencode.json')
      .closest('span[title]')
    expect(signalsGroup?.getAttribute('title')).toContain('config.opencode.json')
    expect(signalsGroup?.getAttribute('title')).toContain('server:playwright')
    expect(signalsGroup?.getAttribute('title')).toContain('extra.json')
  })

  it('muestra comando y catálogo con badge y la ruta truncable con LongText', async () => {
    const longPath = `/proyectos/${'qa-'.repeat(20)}final`
    mocks.get.mockResolvedValue({
      projectPath: longPath,
      playwrightCmd: 'npx playwright test',
      projectFeatures: { mcp: { detected: false, signals: [] } },
    })
    renderCard({ compact: false, tree: { total: 42, projects: ['chromium'] } })

    expect(await screen.findByText(longPath)).toBeTruthy()
    expect(screen.getByText(longPath).className).toContain('truncate')
    expect(screen.getByText('npx playwright test')).toBeTruthy()
    expect(screen.getByText('42 tests')).toBeTruthy()
  })
})
