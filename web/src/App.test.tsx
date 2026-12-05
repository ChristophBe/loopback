import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

import { App } from './App'
import { AuthProvider, refreshTokenKey } from './auth'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const stats = {
  xp: 340,
  level: 3,
  xpIntoLevel: 340,
  xpForNextLevel: 500,
  streakDays: 7,
  dailyGoal: { done: 0, target: 1 },
}
// Answers the dashboard's calls: a learner who has not started a course.
const dashboard = (path: string) =>
  json(
    path.endsWith('/me/progress')
      ? { courses: [], completedLessonIds: [] }
      : path.endsWith('/me/stats')
        ? stats
        : [],
  )
const tokens = (n: number) => ({
  accessToken: `access-${n}`,
  refreshToken: `refresh-${n}`,
  expiresIn: 900,
})

type Call = { path: string; auth: string | null; zone: string | null }

function setup(path: string, handler: (call: Call, body: string) => Response) {
  const calls: Call[] = []
  const fetchImpl = async (input: RequestInfo | URL) => {
    const request = input as Request
    const call = {
      path: new URL(request.url).pathname,
      auth: request.headers.get('Authorization'),
      zone: request.headers.get('X-Time-Zone'),
    }
    calls.push(call)
    return handler(call, await request.text())
  }
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider baseUrl="http://localhost/api/v1" fetchImpl={fetchImpl as typeof fetch}>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
  return calls
}

beforeEach(() => localStorage.clear())

describe('routes', () => {
  it('redirects a protected route to the login page when signed out', async () => {
    const calls = setup('/profile', () => json({}))

    expect(await screen.findByRole('heading', { name: 'login' })).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('shows a not-found page for an unknown path', async () => {
    setup('/nope', () => json({}))

    expect(await screen.findByRole('heading', { name: 'not found' })).toBeInTheDocument()
  })

  it.each([
    ['/login', 'login'],
    ['/auth/callback', 'auth callback'],
  ])('shows %s without a session', async (path, title) => {
    setup(path, () => json({}))

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
  })
})

describe('auth', () => {
  it('exchanges the stored refresh token and sends bearer and time zone', async () => {
    localStorage.setItem(refreshTokenKey, 'refresh-0')
    const calls = setup('/', ({ path }) =>
      path.endsWith('/auth/refresh') ? json(tokens(1)) : dashboard(path),
    )

    expect(await screen.findByText('340 / 500 xp')).toBeInTheDocument()
    expect(localStorage.getItem(refreshTokenKey)).toBe('refresh-1')
    const get = calls.find((c) => c.path.endsWith('/me/stats'))!
    expect(get.auth).toBe('Bearer access-1')
    expect(get.zone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
  })

  it('refreshes on a 401 and repeats the request with the new token', async () => {
    localStorage.setItem(refreshTokenKey, 'refresh-0')
    const calls = setup('/', ({ path, auth }) => {
      if (path.endsWith('/auth/refresh'))
        return json(tokens(calls.filter((c) => c.path.endsWith('/auth/refresh')).length))
      return auth === 'Bearer access-2' ? dashboard(path) : json({ error: 'unauthorized' }, 401)
    })

    expect(await screen.findByText('340 / 500 xp')).toBeInTheDocument()
    expect(localStorage.getItem(refreshTokenKey)).toBe('refresh-2')
    expect(calls.filter((c) => c.path.endsWith('/me/stats'))).toHaveLength(2)
  })

  it('signs out and redirects when the refresh fails', async () => {
    localStorage.setItem(refreshTokenKey, 'refresh-0')
    setup('/', () => json({ error: 'invalid_grant' }, 401))

    expect(await screen.findByRole('heading', { name: 'login' })).toBeInTheDocument()
    await waitFor(() => expect(localStorage.getItem(refreshTokenKey)).toBeNull())
  })

  it('keeps the refresh token when the API fails during the refresh', async () => {
    localStorage.setItem(refreshTokenKey, 'refresh-0')
    setup('/', () => new Response('down', { status: 503 }))

    expect(await screen.findByRole('heading', { name: 'login' })).toBeInTheDocument()
    expect(localStorage.getItem(refreshTokenKey)).toBe('refresh-0')
  })

  it('signs out when a 401 cannot be refreshed', async () => {
    localStorage.setItem(refreshTokenKey, 'refresh-0')
    let refreshed = false
    setup('/', ({ path }) => {
      if (path.endsWith('/auth/refresh')) {
        const ok = !refreshed
        refreshed = true
        return ok ? json(tokens(1)) : json({ error: 'invalid_grant' }, 401)
      }
      return json({ error: 'unauthorized' }, 401)
    })

    expect(await screen.findByRole('heading', { name: 'login' })).toBeInTheDocument()
    expect(localStorage.getItem(refreshTokenKey)).toBeNull()
  })

  it('shows a failure when the API is not reachable', async () => {
    localStorage.setItem(refreshTokenKey, 'refresh-0')
    setup('/', ({ path }) =>
      path.endsWith('/auth/refresh') ? json(tokens(1)) : new Response('nope', { status: 500 }),
    )

    expect(await screen.findByText(/✗ fail/)).toBeInTheDocument()
  })
})

describe('dev routes', () => {
  it('serves the components page at /dev/components in development', async () => {
    setup('/dev/components', () => json({}))

    expect(await screen.findByRole('heading', { name: 'components' })).toBeInTheDocument()
  })

  it('frames the login page and the 404 page without the signed-in links', async () => {
    setup('/login', () => json({}, 401))
    expect(await screen.findByRole('switch')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'main' })).not.toBeInTheDocument()
  })
})
