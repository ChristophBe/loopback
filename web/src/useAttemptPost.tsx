import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { useAuth } from './auth'
import type { components } from './gen/api'

/** The type-specific `answers` object of the `AttemptRequest` schema. */
export type Answers = components['schemas']['AttemptRequest']['answers']

export type AttemptStatus = 'idle' | 'sending' | 'sent' | 'failed'

/**
 * Posts the result of a finished quiz or flashcard set to
 * `POST /exercises/{id}/attempts`. The result stays in memory, so `retry`
 * sends the same answers again after a failure. A 401 that survives the
 * token refresh signs out and goes to `/login`.
 */
export function useAttemptPost(exerciseId: number) {
  const { api, signOut } = useAuth()
  const navigate = useNavigate()
  const [status, setStatus] = useState<AttemptStatus>('idle')
  const answers = useRef<Answers>(undefined)
  // Ignores the response of a post that `reset` or a newer post has replaced.
  const generation = useRef(0)
  const sending = useRef(false)

  const send = useCallback(async () => {
    // A double click must not post the result twice.
    if (!answers.current || sending.current) return
    sending.current = true
    const mine = ++generation.current
    setStatus('sending')
    let ok = false
    let unauthorized = false
    try {
      const { response } = await api.POST('/exercises/{id}/attempts', {
        params: { path: { id: exerciseId } },
        body: { answers: answers.current },
      })
      ok = response.ok
      unauthorized = response.status === 401
    } catch {
      // A network error is a failed post like any other.
    }
    if (mine !== generation.current) return
    sending.current = false
    if (unauthorized) {
      // The token was refused even after a refresh: end the session so /login stays open.
      signOut()
      void navigate('/login', { replace: true })
    }
    setStatus(ok ? 'sent' : 'failed')
  }, [api, exerciseId, navigate, signOut])

  const post = useCallback(
    (result: Answers) => {
      answers.current = result
      void send()
    },
    [send],
  )

  /** Forgets the result, for a new round. */
  const reset = useCallback(() => {
    answers.current = undefined
    generation.current++
    sending.current = false
    setStatus('idle')
  }, [])

  const retry = useCallback(() => void send(), [send])

  return { status, post, retry, reset }
}

/** The save status line of a result, with a retry button after a failure. */
export function AttemptStatusLine({
  status,
  onRetry,
}: {
  status: AttemptStatus
  onRetry: () => void
}) {
  if (status === 'idle') return null
  if (status === 'sending') return <p role="status">$ saving result</p>
  if (status === 'sent') return <p role="status">✓ result saved</p>
  return (
    <div role="alert">
      <p className="fail">✗ fail: could not save your result</p>
      <button type="button" className="lb-btn" onClick={onRetry}>
        send again
      </button>
    </div>
  )
}
