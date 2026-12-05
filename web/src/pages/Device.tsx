import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'

import { useAuth } from '../auth'
import { authErrorMessage, errorCode, unreachable } from './authErrors'
import { HeroFrame } from './HeroFrame'

type Result = { kind: 'approved' } | { kind: 'error'; text: string }

const notFound = 'unknown or expired code: check the code in your IDE and try again'

export function Device() {
  const { api } = useAuth()
  const [params] = useSearchParams()
  const [userCode, setUserCode] = useState(params.get('user_code') ?? '')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>()

  async function approve(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setResult(undefined)
    try {
      const { response, error } = await api.POST('/auth/device/approve', {
        body: { userCode: userCode.trim() },
      })
      if (response.ok) setResult({ kind: 'approved' })
      else
        setResult({
          kind: 'error',
          text: response.status === 404 ? notFound : authErrorMessage(errorCode(error)),
        })
    } catch {
      setResult({ kind: 'error', text: unreachable })
    } finally {
      setBusy(false)
    }
  }

  return (
    <HeroFrame label="sign in" title="device">
      {result?.kind === 'approved' ? (
        <p role="status">✓ approved: return to your IDE, it signs in on its own</p>
      ) : (
        <form onSubmit={approve}>
          <label className="lb-label" htmlFor="device-code">
            enter the code shown in your IDE
          </label>
          <div className="lb-prompt">
            <span className="lb-prompt__glyph" aria-hidden="true">
              $
            </span>
            <input
              id="device-code"
              className="lb-input"
              required
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="ABCD-EFGH"
              value={userCode}
              onChange={(e) => setUserCode(e.target.value)}
            />
          </div>
          {result?.kind === 'error' && (
            <p role="alert" className="lb-field-error">
              ✗ fail: {result.text}
            </p>
          )}
          <p>
            <button type="submit" className="lb-btn lb-btn--primary" disabled={busy}>
              approve
            </button>
          </p>
        </form>
      )}
    </HeroFrame>
  )
}
