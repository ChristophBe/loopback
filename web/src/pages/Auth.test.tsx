import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

import { App } from '../App'
import { AuthProvider, refreshTokenKey } from '../auth'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const tokens = { accessToken: 'access-1', refreshToken: 'refresh-1', expiresIn: 900 }
const config = {
  version: 'test',
  gamification: { xpPerLesson: 50, levelXp: [500, 600], dailyGoalLessons: 1 },
}

type Call = { method: string; path: string; body: string }

function setup(path: string, handler: (call: Call) => Response, signedIn = false) {
  const calls: Call[] = []
  if (signedIn) localStorage.setItem(refreshTokenKey, 'refresh-0')
  const fetchImpl = async (input: RequestInfo | URL) => {
    const request = input as Request
    const call = {
      method: request.method,
      path: new URL(request.url).pathname.replace('/api/v1', ''),
      body: await request.text(),
    }
    calls.push(call)
    if (call.path === '/auth/refresh') return json(tokens)
    return handler(call)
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

const home = (call: Call) => (call.path === '/config' ? json(config) : json({}))

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllEnvs())

describe('login', () => {
  it('links the provider buttons to the OAuth start endpoint', async () => {
    setup('/login', home)

    expect(await screen.findByRole('link', { name: 'github' })).toHaveAttribute(
      'href',
      '/api/v1/auth/oauth/github',
    )
    expect(screen.getByRole('link', { name: 'google' })).toHaveAttribute(
      'href',
      '/api/v1/auth/oauth/google',
    )
  })

  it('requests a magic link and confirms it', async () => {
    const calls = setup('/login', (call) =>
      call.path === '/auth/magic-link' ? new Response(null, { status: 202 }) : json({}),
    )

    await userEvent.type(await screen.findByLabelText(/sign-in link by email/), 'a@b.dev')
    await userEvent.click(screen.getByRole('button', { name: 'email me a link' }))

    expect(await screen.findByText(/✓ sent: check a@b.dev/)).toBeInTheDocument()
    const call = calls.find((c) => c.path === '/auth/magic-link')!
    expect(JSON.parse(call.body)).toEqual({ email: 'a@b.dev' })
  })

  it('shows the error of a rejected magic-link request', async () => {
    setup('/login', () => json({ error: 'invalid_request' }, 400))

    await userEvent.type(await screen.findByLabelText(/sign-in link by email/), 'a@b.dev')
    await userEvent.click(screen.getByRole('button', { name: 'email me a link' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('✗ fail: the request was not valid')
  })

  it('signs in with dev login and goes to the dashboard', async () => {
    const calls = setup('/login', (call) =>
      call.path === '/auth/dev-login' ? json(tokens) : home(call),
    )

    await userEvent.click(await screen.findByRole('button', { name: 'dev login' }))

    expect(await screen.findByText(/50 xp per lesson/)).toBeInTheDocument()
    expect(calls.find((c) => c.path === '/auth/dev-login')!.method).toBe('POST')
    expect(localStorage.getItem(refreshTokenKey)).toBe('refresh-1')
  })

  it('hides the dev login button when the API answers 404', async () => {
    setup('/login', () => json({ error: 'not_found' }, 404))

    await userEvent.click(await screen.findByRole('button', { name: 'dev login' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'dev login' })).toBeNull())
  })

  it('does not offer dev login outside DEV builds', async () => {
    vi.stubEnv('DEV', false)
    setup('/login', home)

    await screen.findByRole('heading', { name: 'login' })
    expect(screen.queryByRole('button', { name: 'dev login' })).toBeNull()
  })

  it('redirects a signed-in learner away from the login page', async () => {
    setup('/login', home, true)

    expect(await screen.findByText(/50 xp per lesson/)).toBeInTheDocument()
  })
})

describe('auth callback', () => {
  it('exchanges the one-time code once, stores the session and goes home', async () => {
    const calls = setup('/auth/callback?code=abc.def', (call) =>
      call.path === '/auth/oauth/exchange' ? json(tokens) : home(call),
    )

    expect(await screen.findByText(/50 xp per lesson/)).toBeInTheDocument()
    const exchanges = calls.filter((c) => c.path === '/auth/oauth/exchange')
    expect(exchanges).toHaveLength(1)
    expect(JSON.parse(exchanges[0].body)).toEqual({ code: 'abc.def' })
    expect(localStorage.getItem(refreshTokenKey)).toBe('refresh-1')
  })

  it('verifies the magic-link token from the emailed link', async () => {
    const calls = setup('/auth/verify?token=tok', (call) =>
      call.path === '/auth/magic-link/verify' ? json(tokens) : home(call),
    )

    expect(await screen.findByText(/50 xp per lesson/)).toBeInTheDocument()
    const call = calls.find((c) => c.path === '/auth/magic-link/verify')!
    expect(JSON.parse(call.body)).toEqual({ token: 'tok' })
  })

  it('shows the failure of a used code and links back to the login', async () => {
    setup('/auth/callback?code=used', () => json({ error: 'invalid_grant' }, 401))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '✗ fail: the link or code is invalid, expired or already used',
    )
    expect(screen.getByRole('link', { name: 'back to login' })).toHaveAttribute('href', '/login')
    expect(localStorage.getItem(refreshTokenKey)).toBeNull()
  })

  it('shows the error code of a failed OAuth redirect without calling the API', async () => {
    const calls = setup('/auth/callback?error=conflict', home)

    expect(await screen.findByRole('alert')).toHaveTextContent('email is not verified')
    expect(calls).toHaveLength(0)
  })

  it('shows an error when neither code nor token is present', async () => {
    const calls = setup('/auth/callback', home)

    expect(await screen.findByRole('alert')).toHaveTextContent('the request was not valid')
    expect(calls).toHaveLength(0)
  })

  it('shows an error when the API is not reachable', async () => {
    setup('/auth/callback?token=tok', () => {
      throw new TypeError('network')
    })

    expect(await screen.findByRole('alert')).toHaveTextContent('could not reach the API')
  })
})

describe('device', () => {
  it('approves the entered code and shows success', async () => {
    const calls = setup(
      '/device',
      (call) =>
        call.path === '/auth/device/approve' ? new Response(null, { status: 204 }) : home(call),
      true,
    )

    await userEvent.type(await screen.findByLabelText(/code shown in your IDE/), 'ABCD-EFGH')
    await userEvent.click(screen.getByRole('button', { name: 'approve' }))

    expect(await screen.findByText(/✓ approved/)).toBeInTheDocument()
    const call = calls.find((c) => c.path === '/auth/device/approve')!
    expect(JSON.parse(call.body)).toEqual({ userCode: 'ABCD-EFGH' })
  })

  it('prefills the code from the user_code query parameter', async () => {
    setup('/device?user_code=WXYZ-1234', home, true)

    expect(await screen.findByLabelText(/code shown in your IDE/)).toHaveValue('WXYZ-1234')
  })

  it('shows an error for an unknown code', async () => {
    setup(
      '/device',
      (call) =>
        call.path === '/auth/device/approve' ? json({ error: 'invalid_grant' }, 404) : home(call),
      true,
    )

    await userEvent.type(await screen.findByLabelText(/code shown in your IDE/), 'NOPE')
    await userEvent.click(screen.getByRole('button', { name: 'approve' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('✗ fail: unknown or expired code')
    expect(screen.queryByText(/✓ approved/)).toBeNull()
  })

  it('redirects to the login page when signed out', async () => {
    setup('/device', home)

    expect(await screen.findByRole('heading', { name: 'login' })).toBeInTheDocument()
  })
})
