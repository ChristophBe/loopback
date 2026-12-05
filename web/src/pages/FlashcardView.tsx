import { useState } from 'react'

import type { components } from '../gen/api'
import type { FlashcardExercise } from '../gen/content'
import { AttemptStatusLine, useAttemptPost } from '../useAttemptPost'

type Card = FlashcardExercise['cards'][number]

/** Reads the cards from the payload of a flashcard set, or undefined when it is malformed. */
export function readCards(payload: components['schemas']['Exercise']['payload']) {
  const cards = payload?.cards
  const valid =
    Array.isArray(cards) &&
    cards.length > 0 &&
    cards.every((c) => typeof c?.front === 'string' && typeof c?.back === 'string')
  return valid ? (cards as Card[]) : undefined
}

/** One card at a time: reveal the answer, then mark the card known or not known. */
export function FlashcardView({ set }: { set: components['schemas']['Exercise'] }) {
  const all = readCards(set.payload)
  // The repeat round holds only the not-known cards; the first round uses all of them.
  const [repeat, setRepeat] = useState<Card[]>()
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [missed, setMissed] = useState<Card[]>([])
  const attempt = useAttemptPost(set.id)

  if (!all) {
    return (
      <>
        <h1>{set.title}</h1>
        <p className="fail">✗ fail: this set has no cards</p>
      </>
    )
  }

  const deck = repeat ?? all
  const done = index >= deck.length
  const start = (next?: Card[]) => {
    setRepeat(next)
    setIndex(0)
    setRevealed(false)
    setMissed([])
    attempt.reset()
  }
  const mark = (known: boolean) => {
    const notKnown = known ? missed : [...missed, deck[index]]
    setMissed(notKnown)
    setIndex(index + 1)
    setRevealed(false)
    // The repeat round holds only part of the set, so it is not an attempt of its own.
    if (!repeat && index + 1 === deck.length) {
      attempt.post({
        known: deck.filter((c) => !notKnown.includes(c)),
        notKnown,
      })
    }
  }

  return (
    <>
      <p className="lb-label">{done ? '✓ done' : `▸ card ${index + 1} of ${deck.length}`}</p>
      <h1>{set.title}</h1>
      {done ? (
        <section aria-label="result">
          <div className="lb-check">
            <div className="lb-check__row">✓ {deck.length - missed.length} known</div>
            <div className={`lb-check__row${missed.length ? ' lb-check__row--fail' : ''}`}>
              {missed.length ? '✗' : '✓'} {missed.length} not known
            </div>
          </div>
          <AttemptStatusLine status={attempt.status} onRetry={attempt.retry} />
          <div className="login-row">
            {missed.length > 0 && (
              <button
                type="button"
                className="lb-btn lb-btn--primary"
                onClick={() => start(missed)}
              >
                repeat not known
              </button>
            )}
            <button type="button" className="lb-btn" onClick={() => start()}>
              start over
            </button>
          </div>
        </section>
      ) : (
        <>
          <article className="lb-card" aria-label="card">
            <p className="lb-label">front</p>
            <p style={{ whiteSpace: 'pre-wrap' }}>{deck[index].front}</p>
            {revealed && (
              <>
                <p className="lb-label">back</p>
                <p style={{ whiteSpace: 'pre-wrap' }}>{deck[index].back}</p>
              </>
            )}
          </article>
          <div className="login-row" style={{ marginTop: 'var(--lb-space-4)' }}>
            {revealed ? (
              <>
                <button type="button" className="lb-btn lb-btn--primary" onClick={() => mark(true)}>
                  known
                </button>
                <button type="button" className="lb-btn" onClick={() => mark(false)}>
                  not known
                </button>
              </>
            ) : (
              <button
                type="button"
                className="lb-btn lb-btn--primary"
                onClick={() => setRevealed(true)}
              >
                show answer
              </button>
            )}
          </div>
        </>
      )}
    </>
  )
}
