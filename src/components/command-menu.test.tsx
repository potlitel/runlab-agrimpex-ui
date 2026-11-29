import { render, screen, fireEvent } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CommandMenu } from './command-menu'

vi.mock('@/context/search-provider', () => ({
  useSearch: () => ({ open: true, setOpen: vi.fn() }),
}))

vi.mock('@/context/theme-provider', () => ({
  useTheme: () => ({ setTheme: vi.fn() }),
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
}))

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal('ResizeObserver', ResizeObserverMock)

beforeAll(() => {
  // jsdom no implementa scrollIntoView, usado por cmdk para scroll de la lista.
  Element.prototype.scrollIntoView = vi.fn()
})

describe('CommandMenu', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the navigation groups and items when the palette is open', () => {
    render(<CommandMenu />)

    expect(screen.getByText('Dashboard')).toBeTruthy()
    expect(screen.getByText('Tests')).toBeTruthy()
    expect(screen.getByText('Configuración')).toBeTruthy()
    expect(screen.getByText('Theme')).toBeTruthy()
  })

  it('filters the items with the live search and highlights the match', async () => {
    render(<CommandMenu />)

    const input = screen.getByPlaceholderText(
      'Buscar acciones, tests o documentación...',
    )
    fireEvent.change(input, { target: { value: 'tests' } })

    const mark = await screen.findByText('Tests')
    expect(mark.tagName).toBe('MARK')
    expect(screen.queryByText('Dashboard')).toBeNull()
  })

  it('shows the empty state when the search has no results', async () => {
    render(<CommandMenu />)

    const input = screen.getByPlaceholderText(
      'Buscar acciones, tests o documentación...',
    )
    fireEvent.change(input, { target: { value: 'xyznonexistent' } })

    expect(await screen.findByText('No results found.')).toBeTruthy()
  })
})
