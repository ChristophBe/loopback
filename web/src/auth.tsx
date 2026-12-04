import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { apiBaseUrl, createApi, type Api } from './api'
import type { components } from './gen/api'

export type Tokens = components['schemas']['TokenResponse']

export const refreshTokenKey = 'loopback.refreshToken'

type Status = 'loading' | 'signedIn' | 'signedOut'

type Auth = {
  status: Status
  api: Api
  signIn: (tokens: Tokens) => void
  signOut: () => void
}

const AuthContext = createContext<Auth | undefined>(undefined)

function readRefreshToken(): string | null {
  try {
    return localStorage.getItem(refreshTokenKey)
  } catch {
    return null
  }
}

function writeRefreshToken(token: string | null) {
  try {
    if (token === null) localStorage.removeItem(refreshTokenKey)
    else localStorage.setItem(refreshTokenKey, token)
  } catch {
    // The session then lasts until the page closes.
  }
}

/** Mutable session state that lives as long as the provider. */
class SessionStore {
  private accessToken: string | undefined
  private inFlight: Promise<boolean> | undefined

  getAccessToken() {
    return this.accessToken
  }

  setAccessToken(token: string | undefined) {
    this.accessToken = token
  }

  /** Runs `start` unless a refresh is already running, and shares its result. */
  share(start: () => Promise<boolean>) {
    this.inFlight ??= start().finally(() => {
      this.inFlight = undefined
    })
    return this.inFlight
  }
}

/**
 * Keeps the access token in memory and the refresh token in localStorage.
 * A stored refresh token is exchanged on load. Refreshes share one request,
 * because a refresh token works once.
 */
export function AuthProvider({
  children,
  baseUrl = apiBaseUrl,
  fetchImpl,
}: {
  children: ReactNode
  baseUrl?: string
  fetchImpl?: typeof globalThis.fetch
}) {
  const [status, setStatus] = useState<Status>(() =>
    readRefreshToken() === null ? 'signedOut' : 'loading',
  )
  const [session] = useState(() => new SessionStore())

  const signIn = useCallback(
    (tokens: Tokens) => {
      session.setAccessToken(tokens.accessToken)
      writeRefreshToken(tokens.refreshToken)
      setStatus('signedIn')
    },
    [session],
  )

  const clearSession = useCallback(() => {
    session.setAccessToken(undefined)
    writeRefreshToken(null)
    setStatus('signedOut')
  }, [session])

  // Revokes the refresh token on the server without waiting for it, so a
  // failing request cannot keep the learner signed in.
  const signOut = useCallback(() => {
    const refreshToken = readRefreshToken()
    clearSession()
    if (refreshToken !== null) {
      createApi(baseUrl, fetchImpl)
        .POST('/auth/logout', { body: { refreshToken } })
        .catch(() => undefined)
    }
  }, [baseUrl, fetchImpl, clearSession])

  const refresh = useCallback(() => {
    return session.share(() =>
      (async () => {
        const refreshToken = readRefreshToken()
        if (refreshToken === null) {
          clearSession()
          return false
        }
        try {
          const { data, response } = await createApi(baseUrl, fetchImpl).POST('/auth/refresh', {
            body: { refreshToken },
          })
          if (data) {
            signIn(data)
            return true
          }
          // Only a rejected token ends the session for good.
          if (response.status === 400 || response.status === 401) {
            clearSession()
            return false
          }
        } catch {
          // Offline: keep the token for the next visit.
        }
        session.setAccessToken(undefined)
        setStatus('signedOut')
        return false
      })(),
    )
  }, [baseUrl, fetchImpl, session, signIn, clearSession])

  const api = useMemo(
    () =>
      createApi(baseUrl, fetchImpl, { getAccessToken: () => session.getAccessToken(), refresh }),
    [baseUrl, fetchImpl, session, refresh],
  )

  useEffect(() => {
    if (status === 'loading') void refresh()
    // Only the first load exchanges the stored token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const value = useMemo(() => ({ status, api, signIn, signOut }), [status, api, signIn, signOut])
  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth needs an AuthProvider')
  return auth
}
