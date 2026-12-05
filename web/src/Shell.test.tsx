import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'

import { Shell } from './Shell'

let status = 'signedIn'
vi.mock('./auth', () => ({ useAuth: () => ({ status }) }))

function setup(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="*" element={<p>page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

const mockSystem = (light: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: light,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))

beforeEach(() => {
  status = 'signedIn'
  delete document.documentElement.dataset.theme
  mockSystem(false)
})
afterEach(() => vi.unstubAllGlobals())

describe('app shell', () => {
  it('shows the wordmark, the three links, the page and the footer', () => {
    setup('/profile')
    const header = screen.getByRole('banner')
    expect(within(header).getByRole('link', { name: /loopback/ })).toHaveAttribute('href', '/')
    const nav = within(header).getByRole('navigation', { name: 'main' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href')),
    ).toEqual(['/', '/practice', '/profile'])
    expect(within(nav).getByRole('link', { name: 'profile' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(nav).getByRole('link', { name: 'dashboard' })).not.toHaveAttribute('aria-current')
    expect(screen.getByText('page')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toHaveTextContent('source on GitHub')
    expect(header).toHaveClass('lb-sticky')
  })

  it('leaves out the signed-in links when signed out', () => {
    status = 'signedOut'
    setup('/login')
    expect(screen.queryByRole('navigation', { name: 'main' })).not.toBeInTheDocument()
    expect(screen.getByRole('switch')).toBeInTheDocument()
  })

  it('paints the dot grid and glow on an overview page', () => {
    const { container } = setup('/')
    expect(container.firstElementChild).toHaveClass('lb-glow')
  })

  it.each(['/course/1', '/practice/quiz/2', '/practice/flashcards/3', '/review/4'])(
    'keeps %s plain',
    (path) => {
      const { container } = setup(path)
      expect(container.firstElementChild).not.toHaveClass('lb-glow')
    },
  )

  it('starts the theme toggle from the system setting and sets data-theme on a click', async () => {
    mockSystem(true)
    setup('/')
    const toggle = screen.getByRole('switch', { name: 'light theme' })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(document.documentElement.dataset.theme).toBe('dark')
    await userEvent.click(toggle)
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
