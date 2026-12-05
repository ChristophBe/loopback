import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, type Location } from 'react-router'

import { apiBaseUrl } from '../api'
import { useAuth } from '../auth'
import { authErrorMessage, errorCode, unreachable } from './authErrors'
import { HeroFrame } from './HeroFrame'

// The local Dex sign-in exists in the dev stack only, so the button is limited to DEV builds.
const providersFor = (dev: boolean) => (dev ? ['github', 'google', 'dex'] : ['github', 'google'])

type Notice = { kind: 'sent' | 'error'; text: string }

const unreachableNotice: Notice = { kind: 'error', text: `✗ fail: ${unreachable}` }

export function Login() {
  const { status, api } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice>()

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

  return (
    <HeroFrame label="sign in" title="login">
      <p className="lb-label">continue with</p>
      <p className="login-row">
        {providersFor(import.meta.env.DEV).map((provider) => (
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
    </HeroFrame>
  )
}
