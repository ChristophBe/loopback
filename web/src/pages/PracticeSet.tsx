import { useState } from 'react'
import { useParams } from 'react-router'

import { useSets } from './PracticePage'

type SetType = 'quiz' | 'flashcard'

/** Placeholder for the quiz and flashcard views: resolves the set and shows its title. */
export function PracticeSet({ type }: { type: SetType }) {
  const { id } = useParams()
  const [attempt, setAttempt] = useState(0)
  const { sets, failed } = useSets(type, attempt)
  const set = /^[1-9]\d*$/.test(id ?? '') ? sets?.find((s) => s.id === Number(id)) : undefined

  return (
    <main className="page">
      <p className="lb-label">practice · {type}</p>
      {failed ? (
        <>
          <h1>{type}</h1>
          <p className="fail">✗ fail: could not reach the API</p>
          <button type="button" className="lb-btn" onClick={() => setAttempt((n) => n + 1)}>
            retry
          </button>
        </>
      ) : !sets ? (
        <p>$ loading</p>
      ) : set ? (
        <h1>{set.title}</h1>
      ) : (
        <>
          <h1>{type} not found</h1>
          <p className="fail">✗ fail: this {type} set does not exist</p>
        </>
      )}
    </main>
  )
}
