import { CodeBlock, type Mark } from '../CodeBlock'
import type { BadCodeReviewExercise } from '../gen/content'
import type { ReviewScore } from '../reviewScore'
import { AttemptStatusLine, type AttemptStatus } from '../useAttemptPost'

const lines = (numbers: number[]) => numbers.join(', ')

/** The result of a submitted review: verdicts on the lines, the notes, a score and a retry. */
export function ReviewResult({
  title,
  review,
  score,
  status,
  onSend,
  retry,
}: {
  title: string
  review: BadCodeReviewExercise
  score: ReviewScore
  status: AttemptStatus
  onSend: () => void
  retry: () => void
}) {
  const marks: Record<number, Mark> = {}
  for (const n of score.correct) marks[n] = 'right'
  for (const n of [...score.wrong, ...score.missed]) marks[n] = 'wrong'
  const notes = Object.fromEntries(review.flaggedLines.map((f) => [f.line, f.note]))
  const total = score.correct.length + score.missed.length
  const perfect = score.correct.length === total && score.wrong.length === 0

  return (
    <>
      <h1>{title}</h1>
      <p className={perfect ? 'pass' : 'fail'}>
        {perfect ? '✓' : '✗'} {score.correct.length} / {total} bad lines found
      </p>
      <ul className="review-score">
        <li>✓ found: {score.correct.length ? lines(score.correct) : 'none'}</li>
        {score.missed.length > 0 && <li className="fail">✗ missed: {lines(score.missed)}</li>}
        {score.wrong.length > 0 && <li className="fail">✗ not a problem: {lines(score.wrong)}</li>}
      </ul>
      <AttemptStatusLine status={status} onRetry={onSend} />
      <CodeBlock code={review.code.source} label={title} flagged={notes} marks={marks} />
      <button type="button" className="lb-btn lb-btn--primary" onClick={retry}>
        retry
      </button>
    </>
  )
}
