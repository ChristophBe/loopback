import { useState } from 'react'

import type { QuizExercise } from '../gen/content'
import { AttemptStatusLine, useAttemptPost } from '../useAttemptPost'

export type Question = QuizExercise['questions'][number]

/** True when the chosen index is the question's answer. */
export const isCorrect = (question: Question, choice: number) => choice === question.answer

/** Reads the questions of an exercise payload, or undefined when it is not a quiz. */
export function readQuestions(payload: { [key: string]: unknown }): Question[] | undefined {
  const questions = payload.questions
  if (!Array.isArray(questions) || questions.length === 0) return undefined
  const valid = questions.every(
    (q) =>
      q &&
      typeof q.prompt === 'string' &&
      Array.isArray(q.choices) &&
      q.choices.length >= 2 &&
      q.choices.every((c: unknown) => typeof c === 'string') &&
      Number.isInteger(q.answer) &&
      q.answer >= 0 &&
      q.answer < q.choices.length &&
      typeof q.explanation === 'string',
  )
  return valid ? (questions as Question[]) : undefined
}

/** One question at a time. Answers are checked in the browser; the finished quiz is posted. */
export function QuizView({
  id,
  title,
  payload,
}: {
  id: number
  title: string
  payload: { [key: string]: unknown }
}) {
  const questions = readQuestions(payload)
  const [index, setIndex] = useState(0)
  const [choice, setChoice] = useState<number | undefined>()
  const [score, setScore] = useState(0)
  const [choices, setChoices] = useState<number[]>([])
  const attempt = useAttemptPost(id)

  if (!questions) {
    return (
      <>
        <h1>{title}</h1>
        <p className="fail">✗ fail: this quiz has no valid questions</p>
      </>
    )
  }

  const done = index >= questions.length
  const restart = () => {
    setIndex(0)
    setChoice(undefined)
    setScore(0)
    setChoices([])
    attempt.reset()
  }

  if (done) {
    return (
      <>
        <h1>{title}</h1>
        <div className="lb-check">
          <div
            className={`lb-check__row${score === questions.length ? '' : ' lb-check__row--warn'}`}
            role="status"
          >
            <span aria-hidden="true">{score === questions.length ? '✓ ' : '▸ '}</span>
            <span>
              score: {score} / {questions.length}
            </span>
          </div>
        </div>
        <AttemptStatusLine status={attempt.status} onRetry={attempt.retry} />
        <button type="button" className="lb-btn lb-btn--primary" onClick={restart}>
          retry
        </button>
      </>
    )
  }

  const question = questions[index]
  const answered = choice !== undefined
  const correct = answered && isCorrect(question, choice)
  const answer = (i: number) => {
    if (answered) return
    setChoice(i)
    if (isCorrect(question, i)) setScore((s) => s + 1)
  }
  const next = () => {
    const chosen = [...choices, choice!]
    setChoices(chosen)
    setIndex((n) => n + 1)
    setChoice(undefined)
    if (index + 1 === questions.length) {
      attempt.post({ choices: chosen, score, total: questions.length })
    }
  }

  return (
    <>
      <h1>{title}</h1>
      <p className="lb-label">
        ▸ question {index + 1} of {questions.length}
      </p>
      <h2>{question.prompt}</h2>
      <ul style={{ display: 'grid', gap: 'var(--lb-space-2)', padding: 0 }}>
        {question.choices.map((text, i) => (
          <li key={i} style={{ listStyle: 'none' }}>
            <button
              type="button"
              className="lb-btn"
              style={{ width: '100%', textAlign: 'left' }}
              aria-pressed={choice === i}
              disabled={answered && choice !== i}
              onClick={() => answer(i)}
            >
              <span className="lb-prompt__glyph">$</span> {text}
            </button>
          </li>
        ))}
      </ul>
      {answered && (
        <div className="lb-check" role="status">
          <div className={`lb-check__row${correct ? '' : ' lb-check__row--fail'}`}>
            {correct ? '✓ pass' : '✗ fail'}: {question.explanation}
            {!correct && (
              <div className="lb-check__detail">
                <span>expected:</span>
                <span>{question.choices[question.answer]}</span>
                <span>got:</span>
                <span>{question.choices[choice]}</span>
              </div>
            )}
          </div>
          <div>
            <button type="button" className="lb-btn lb-btn--primary" onClick={next}>
              {index + 1 < questions.length ? 'next' : 'finish'}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
