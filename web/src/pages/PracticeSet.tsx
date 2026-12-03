import { useState } from 'react'
import { useParams } from 'react-router'

import { FlashcardView } from './FlashcardView'
import { useSets } from './PracticePage'
import { QuizView } from './QuizView'

type SetType = 'quiz' | 'flashcard'

/** Placeholder for the quiz and flashcard views: resolves the set and shows its title. */
export function PracticeSet({ type }: { type: SetType }) {
  const [attempt, setAttempt] = useState(0)
  // The key starts a fresh load for every type and every retry.
  return <SetView key={`${type}-${attempt}`} type={type} retry={() => setAttempt((n) => n + 1)} />
}

function SetView({ type, retry }: { type: SetType; retry: () => void }) {
  const { id } = useParams()
  const { sets, failed } = useSets(type)
  const set = /^[1-9]\d*$/.test(id ?? '') ? sets?.find((s) => s.id === Number(id)) : undefined

  return (
    <main className="page">
      <p className="lb-label">practice · {type}</p>
      {failed ? (
        <>
          <h1>{type}</h1>
          <p className="fail">✗ fail: could not reach the API</p>
          <button type="button" className="lb-btn" onClick={retry}>
            retry
          </button>
        </>
      ) : !sets ? (
        <p>$ loading</p>
      ) : set && type === 'flashcard' ? (
        <FlashcardView key={set.id} set={set} />
      ) : set ? (
        type === 'quiz' ? (
          <QuizView key={set.id} id={set.id} title={set.title} payload={set.payload} />
        ) : (
          <h1>{set.title}</h1>
        )
      ) : (
        <>
          <h1>{type} not found</h1>
          <p className="fail">✗ fail: this {type} set does not exist</p>
        </>
      )}
    </main>
  )
}
