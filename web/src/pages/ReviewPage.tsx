import { useState } from 'react'
import { useParams } from 'react-router'

import { CodeBlock } from '../CodeBlock'
import type { components } from '../gen/api'
import type { BadCodeReviewExercise } from '../gen/content'
import { scoreReview, type ReviewScore } from '../reviewScore'
import { useAttemptPost } from '../useAttemptPost'
import { ReviewResult } from './ReviewResult'
import { useExercise } from './PracticePage'

type Exercise = components['schemas']['Exercise']

/** The review payload of an exercise, or undefined when it is malformed. */
function reviewOf(exercise: Exercise) {
  const p = exercise.payload as Partial<BadCodeReviewExercise>
  return typeof p.code?.source === 'string' && Array.isArray(p.flaggedLines)
    ? (p as BadCodeReviewExercise)
    : undefined
}

export function ReviewPage() {
  const [attempt, setAttempt] = useState(0)
  // The key starts a fresh load for every retry.
  return <ReviewView key={attempt} retry={() => setAttempt((n) => n + 1)} />
}

function ReviewView({ retry }: { retry: () => void }) {
  const { id } = useParams()
  const state = useExercise(id, 'review')
  const exercise = state.status === 'ready' ? state.exercise : undefined
  const review = exercise && reviewOf(exercise)

  return (
    <main className="page">
      <p className="lb-label">practice · review</p>
      {state.status === 'failed' ? (
        <>
          <h1>review</h1>
          <p className="fail">✗ fail: could not reach the API</p>
          <button type="button" className="lb-btn" onClick={retry}>
            retry
          </button>
        </>
      ) : state.status === 'loading' ? (
        <p>$ loading</p>
      ) : exercise && review ? (
        <ReviewExercise key={exercise.id} id={exercise.id} title={exercise.title} review={review} />
      ) : (
        <>
          <h1>review not found</h1>
          <p className="fail">✗ fail: this review does not exist</p>
        </>
      )}
    </main>
  )
}

function ReviewExercise({
  id,
  title,
  review,
}: {
  id: number
  title: string
  review: BadCodeReviewExercise
}) {
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())
  const [score, setScore] = useState<ReviewScore | undefined>()
  const attempt = useAttemptPost(id)

  const toggle = (line: number) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (!next.delete(line)) next.add(line)
      return next
    })
  }

  if (score) {
    return (
      <ReviewResult
        title={title}
        review={review}
        score={score}
        status={attempt.status}
        onSend={attempt.retry}
        retry={() => {
          setSelected(new Set())
          setScore(undefined)
          attempt.reset()
        }}
      />
    )
  }

  return (
    <>
      <h1>{title}</h1>
      <p>select the lines you think are bad</p>
      <CodeBlock
        code={review.code.source}
        label={title}
        selectable
        selected={selected}
        onToggle={toggle}
      />
      <button
        type="button"
        className="lb-btn lb-btn--primary"
        onClick={() => {
          const result = scoreReview(
            review.flaggedLines.map((f) => f.line),
            selected,
          )
          setScore(result)
          attempt.post({ selectedLines: [...selected].sort((a, b) => a - b), ...result })
        }}
      >
        submit
      </button>
    </>
  )
}
