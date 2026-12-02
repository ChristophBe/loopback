import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, type Location } from 'react-router'

import { apiBaseUrl } from '../api'
import { useAuth, type Tokens } from '../auth'
import { authErrorMessage, errorCode, unreachable } from './authErrors'

const providers = ['github', 'google']

// POST /auth/dev-login is not in the OpenAPI spec, so the typed client does not know it.
type DevLoginClient = {
  POST: (path: string) => Promise<{ data?: Tokens; response: Response }>
}

type Notice = { kind: 'sent' | 'error'; text: string }

const unreachableNotice: Notice = { kind: 'error', text: `✗ fail: ${unreachable}` }

export function Login() {
  const { status, api, signIn } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice>()
  // The dev button is shown in DEV builds (the local stack runs Vite). A 404 from
  // the API means AUTH_DEV_LOGIN is off there, so the button disappears.
  const [devLogin, setDevLogin] = useState(import.meta.env.DEV)

  if (status === 'signedIn') {
    const from = (location.state as { from?: Location } | null)?.from
    return <Navigate to={from ? from.pathname + from.search : '/'} replace />
  }

  async function requestLink(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setNotice(undefined)
    try {
      const { response, error } = await api.POST('/auth/magic-link', { body: { email } })
      setNotice(
        response.ok
          ? { kind: 'sent', text: `✓ sent: check ${email} for the sign-in link` }
          : { kind: 'error', text: `✗ fail: ${authErrorMessage(errorCode(error))}` },
      )
    } catch {
      setNotice(unreachableNotice)
    } finally {
      setBusy(false)
    }
  }

  async function runDevLogin() {
    setBusy(true)
    setNotice(undefined)
    try {
      const { data, response } = await (api as unknown as DevLoginClient).POST('/auth/dev-login')
      if (data) signIn(data)
      else if (response.status === 404) setDevLogin(false)
      else setNotice({ kind: 'error', text: `✗ fail: ${authErrorMessage(undefined)}` })
    } catch {
      setNotice(unreachableNotice)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page">
      <p className="label">sign in</p>
      <h1>login</h1>

      <p className="label">continue with</p>
      <p className="login-row">
        {providers.map((provider) => (
          <a key={provider} className="lb-btn" href={`${apiBaseUrl}/auth/oauth/${provider}`}>
            {provider}
          </a>
        ))}
      </p>

      <form onSubmit={requestLink}>
        <label className="lb-label" htmlFor="login-email">
          or get a sign-in link by email
        </label>
        <div className="lb-prompt">
          <span className="lb-prompt__glyph" aria-hidden="true">
            $
          </span>
          <input
            id="login-email"
            className="lb-input"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <p>
          <button type="submit" className="lb-btn lb-btn--primary" disabled={busy}>
            email me a link
          </button>
        </p>
      </form>

      {notice && (
        <p
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={notice.kind === 'error' ? 'fail' : undefined}
        >
          {notice.text}
        </p>
      )}

      {devLogin && (
        <p>
          <button type="button" className="lb-btn" disabled={busy} onClick={runDevLogin}>
            dev login
          </button>
        </p>
      )}
    </main>
  )
}
