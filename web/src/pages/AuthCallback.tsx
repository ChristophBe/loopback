import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'

import { useAuth } from '../auth'
import { authErrorMessage, errorCode } from './authErrors'

/**
 * Finishes a sign-in. The OAuth redirect brings `code` (or `error`), the emailed
 * link brings `token`. Both are single-use, so the exchange runs once.
 */
export function AuthCallback() {
  const { status, api, signIn } = useAuth()
  const [params] = useSearchParams()
  const [failure, setFailure] = useState<string>()
  const started = useRef(false)

  const code = params.get('code')
  const token = params.get('token')
  const errorParam = params.get('error')

  useEffect(() => {
    if (started.current || errorParam || (!code && !token)) return
    started.current = true
    void (async () => {
      try {
        const { data, error } = code
          ? await api.POST('/auth/oauth/exchange', { body: { code } })
          : await api.POST('/auth/magic-link/verify', { body: { token: token! } })
        if (data) signIn(data)
        else setFailure(authErrorMessage(errorCode(error)))
      } catch {
        setFailure(authErrorMessage(undefined))
      }
    })()
  }, [api, signIn, code, token, errorParam])

  if (status === 'signedIn') return <Navigate to="/" replace />

  const text = errorParam
    ? authErrorMessage(errorParam)
    : !code && !token
      ? authErrorMessage('invalid_request')
      : failure

  return (
    <main className="page">
      <p className="label">sign in</p>
      <h1>auth callback</h1>
      {text ? (
        <>
          <p role="alert" className="fail">
            ✗ fail: {text}
          </p>
          <p>
            <Link to="/login" className="lb-btn">
              back to login
            </Link>
          </p>
        </>
      ) : (
        <p>$ signing in</p>
      )}
    </main>
  )
}
