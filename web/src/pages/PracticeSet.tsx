import { useState } from 'react'
import { useParams } from 'react-router'

import { FlashcardView } from './FlashcardView'
import { useExercise } from './PracticePage'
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
  const state = useExercise(id, type)

  return (
    <main className="page">
      <p className="lb-label">practice · {type}</p>
      {state.status === 'failed' ? (
        <>
          <h1>{type}</h1>
          <p className="fail">✗ fail: could not reach the API</p>
          <button type="button" className="lb-btn" onClick={retry}>
            retry
          </button>
        </>
      ) : state.status === 'loading' ? (
        <p>$ loading</p>
      ) : state.status === 'ready' && type === 'flashcard' ? (
        <FlashcardView key={state.exercise.id} set={state.exercise} />
      ) : state.status === 'ready' ? (
        <QuizView
          key={state.exercise.id}
          id={state.exercise.id}
          title={state.exercise.title}
          payload={state.exercise.payload}
        />
      ) : (
        <>
          <h1>{type} not found</h1>
          <p className="fail">✗ fail: this {type} set does not exist</p>
        </>
      )}
    </main>
  )
}
