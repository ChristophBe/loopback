import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

import { App } from '../App'
import { AuthProvider, refreshTokenKey } from '../auth'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const stats = {
  xp: 340,
  level: 3,
  xpIntoLevel: 120,
  xpForNextLevel: 500,
  streakDays: 7,
  dailyGoal: { done: 1, target: 2 },
}

function setup(handler: (path: string, init?: Request) => Response) {
  localStorage.setItem(refreshTokenKey, 'refresh-0')
  const fetchImpl = async (input: RequestInfo | URL) => {
    const path = new URL((input as Request).url).pathname
    if (path.endsWith('/auth/refresh'))
      return json({ accessToken: 'a', refreshToken: 'refresh-1', expiresIn: 900 })
    return handler(path, input as Request)
  }
  render(
    <MemoryRouter initialEntries={['/profile']}>
      <AuthProvider baseUrl="http://localhost/api/v1" fetchImpl={fetchImpl as typeof fetch}>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => localStorage.clear())

describe('profile page', () => {
  it('shows the email, level, xp, streak and daily goal', async () => {
    setup((path) =>
      path.endsWith('/me/stats') ? json(stats) : json({ id: 1, email: 'ada@example.com' }),
    )

    expect(await screen.findByText('ada@example.com')).toBeInTheDocument()
    expect(screen.getByText('level 3')).toBeInTheDocument()
    expect(screen.getByText('340 xp total')).toBeInTheDocument()
    expect(screen.getByText('120 / 500 xp')).toBeInTheDocument()
    expect(screen.getByText('7-day streak')).toBeInTheDocument()
    expect(screen.getByText('daily goal 1 / 2 lessons')).toBeInTheDocument()
  })

  it('shows xp and streak as chips and the level on the xp bar', async () => {
    setup((path) =>
      path.endsWith('/me/stats') ? json(stats) : json({ id: 1, email: 'ada@example.com' }),
    )

    expect(await screen.findByText('340 xp total')).toHaveClass('lb-chip')
    expect(screen.getByText('7-day streak')).toHaveClass('lb-chip', 'lb-chip--streak')
    expect(screen.getByText('level 3').closest('.lb-xp')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'profile' })).toHaveClass('lb-display')
  })

  it('marks a reached daily goal', async () => {
    setup((path) =>
      path.endsWith('/me/stats')
        ? json({ ...stats, dailyGoal: { done: 2, target: 2 } })
        : json({ id: 1, email: 'ada@example.com' }),
    )

    expect(await screen.findByText('✓ daily goal 2 / 2 lessons')).toBeInTheDocument()
  })

  it('shows a failure when the API fails', async () => {
    setup(() => new Response('down', { status: 500 }))

    expect(await screen.findByText(/✗ fail/)).toBeInTheDocument()
  })

  it('signs out, clears the session and goes to the login page', async () => {
    setup((path) =>
      path.endsWith('/me/stats') ? json(stats) : json({ id: 1, email: 'ada@example.com' }),
    )

    await userEvent.click(await screen.findByRole('button', { name: 'sign out' }))

    expect(await screen.findByRole('heading', { name: 'login' })).toBeInTheDocument()
    await waitFor(() => expect(localStorage.getItem(refreshTokenKey)).toBeNull())
  })

  it('revokes the refresh token on the server when signing out', async () => {
    const logouts: unknown[] = []
    setup((path, req) => {
      if (path.endsWith('/auth/logout')) {
        void req
          ?.clone()
          .json()
          .then((b: unknown) => logouts.push(b))
        return new Response(null, { status: 204 })
      }
      return path.endsWith('/me/stats') ? json(stats) : json({ id: 1, email: 'ada@example.com' })
    })

    await userEvent.click(await screen.findByRole('button', { name: 'sign out' }))

    await waitFor(() => expect(logouts).toEqual([{ refreshToken: 'refresh-1' }]))
  })

  it('signs out locally when the logout request fails', async () => {
    setup((path) => {
      if (path.endsWith('/auth/logout')) throw new TypeError('offline')
      return path.endsWith('/me/stats') ? json(stats) : json({ id: 1, email: 'ada@example.com' })
    })

    await userEvent.click(await screen.findByRole('button', { name: 'sign out' }))

    expect(await screen.findByRole('heading', { name: 'login' })).toBeInTheDocument()
    expect(localStorage.getItem(refreshTokenKey)).toBeNull()
  })
})
