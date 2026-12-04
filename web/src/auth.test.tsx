import { act, render, waitFor } from '@testing-library/react'

import { AuthProvider, refreshTokenKey, useAuth } from './auth'

type Seen = { signOut: () => void; status: string }

function Probe({ onAuth }: { onAuth: (auth: Seen) => void }) {
  const { signOut, status } = useAuth()
  onAuth({ signOut, status })
  return null
}

beforeEach(() => localStorage.clear())

describe('sign out during a refresh', () => {
  it('stays signed out and revokes the token the refresh returns', async () => {
    localStorage.setItem(refreshTokenKey, 'refresh-0')
    let seen: Seen = { signOut: () => undefined, status: '' }
    const logouts: string[] = []
    let finishRefresh: () => void = () => undefined
    const fetchImpl = async (input: RequestInfo | URL) => {
      const req = input as Request
      const path = new URL(req.url).pathname
      if (path.endsWith('/auth/refresh')) {
        await new Promise<void>((resolve) => (finishRefresh = resolve))
        return new Response(
          JSON.stringify({ accessToken: 'a', refreshToken: 'refresh-1', expiresIn: 900 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      logouts.push(((await req.json()) as { refreshToken: string }).refreshToken)
      return new Response(null, { status: 204 })
    }
    render(
      <AuthProvider baseUrl="http://localhost/api/v1" fetchImpl={fetchImpl as typeof fetch}>
        <Probe onAuth={(auth) => (seen = auth)} />
      </AuthProvider>,
    )
    expect(seen.status).toBe('loading')

    act(() => seen.signOut())
    await waitFor(() => expect(logouts).toEqual(['refresh-0']))
    await act(async () => finishRefresh())

    await waitFor(() => expect(logouts).toEqual(['refresh-0', 'refresh-1']))
    expect(seen.status).toBe('signedOut')
    expect(localStorage.getItem(refreshTokenKey)).toBeNull()
  })
})
