import type { ReactNode } from 'react'

type Props = {
  language: string
  project: string
  number: number
  minutes: number
  title: string
  body?: string
  xp: number
  /** The lesson the learner does today: the only highlighted card in a list. */
  current?: boolean
  /** A finished lesson drops the body and offers `redo`. */
  done?: boolean
  action?: ReactNode
}

export function LessonCard({
  language,
  project,
  number,
  minutes,
  title,
  body,
  xp,
  current = false,
  done = false,
  action,
}: Props) {
  const nn = String(number).padStart(2, '0')
  return (
    <article className={['lb-lesson', current && 'lb-lesson--current'].filter(Boolean).join(' ')}>
      <p className="lb-label">{`${language} · ${project} · lesson ${nn} · ${minutes} min`}</p>
      <h3 className="lb-lesson__title">{title}</h3>
      {body && !done && <p className="lb-lesson__body">{body}</p>}
      <div className="lb-lesson__foot">
        <span>
          {done && <span aria-hidden="true">✓ </span>}
          {xp} xp
        </span>
        {action}
      </div>
    </article>
  )
}
