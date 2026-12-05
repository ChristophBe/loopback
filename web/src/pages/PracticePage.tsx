import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'

import { useAuth } from '../auth'
import type { components } from '../gen/api'

type Course = components['schemas']['Course']
type Exercise = components['schemas']['Exercise']
type SetType = 'quiz' | 'flashcard' | 'review'

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; groups: { course: Course; sets: Exercise[] }[] }

/** The route segment of a set type: `/practice/quiz/:id` and `/practice/flashcards/:id`. */
export const setPath = (type: string) => (type === 'quiz' ? 'quiz' : 'flashcards')

/** The result of `useExercise`: the exercise once loaded, else why there is none yet. */
export type ExerciseState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'notFound' }
  | { status: 'ready'; exercise: Exercise }

/**
 * Loads one exercise through `GET /exercises/{id}`. An id that is not a positive
 * integer, an id the API rejects as invalid, an unknown id and an exercise of another type are all `notFound`.
 */
export function useExercise(id: string | undefined, type: SetType): ExerciseState {
  const { api } = useAuth()
  const [loaded, setLoaded] = useState<{ id: string; state: ExerciseState }>()
  const valid = /^[1-9]\d*$/.test(id ?? '')

  useEffect(() => {
    if (!valid || !id) return
    let active = true
    const done = (state: ExerciseState) => active && setLoaded({ id, state })
    api
      .GET('/exercises/{id}', { params: { path: { id: Number(id) } } })
      .then(({ data, response }) => {
        if (data)
          done(data.type === type ? { status: 'ready', exercise: data } : { status: 'notFound' })
        else
          done({
            status: response.status === 404 || response.status === 400 ? 'notFound' : 'failed',
          })
      })
      .catch(() => done({ status: 'failed' }))
    return () => {
      active = false
    }
  }, [api, id, type, valid])

  if (!valid) return { status: 'notFound' }
  return loaded && loaded.id === id ? loaded.state : { status: 'loading' }
}

/** Groups the sets by course in course order and drops courses without sets. */
export function groupByCourse(courses: Course[], sets: Exercise[]) {
  return courses
    .map((course) => ({ course, sets: sets.filter((s) => s.courseId === course.id) }))
    .filter((g) => g.sets.length > 0)
}

export function PracticePage() {
  const { api } = useAuth()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([
      api.GET('/courses'),
      api.GET('/exercises', { params: { query: { type: 'quiz' } } }),
      api.GET('/exercises', { params: { query: { type: 'flashcard' } } }),
    ])
      .then(([courses, quizzes, cards]) => {
        if (!active) return
        if (!courses.data || !quizzes.data || !cards.data) return setState({ status: 'error' })
        setState({
          status: 'ready',
          groups: groupByCourse(courses.data, [
            ...quizzes.data.filter((s) => s.type === 'quiz'),
            ...cards.data.filter((s) => s.type === 'flashcard'),
          ]),
        })
      })
      .catch(() => active && setState({ status: 'error' }))
    return () => {
      active = false
    }
  }, [api, attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  return (
    <main className="page">
      <p className="lb-label">practice</p>
      <h1>practice</h1>
      {state.status === 'loading' && <p>$ loading</p>}
      {state.status === 'error' && (
        <>
          <p className="fail">✗ fail: could not reach the API</p>
          <button type="button" className="lb-btn" onClick={retry}>
            retry
          </button>
        </>
      )}
      {state.status === 'ready' && state.groups.length === 0 && (
        <p>$ no quizzes or flashcards yet. Finish a lesson to unlock practice.</p>
      )}
      {state.status === 'ready' &&
        state.groups.map(({ course, sets }) => (
          <section
            key={course.id}
            aria-labelledby={`course-${course.id}`}
            style={{ marginBottom: 'var(--lb-space-6)' }}
          >
            <p className="lb-label">
              {course.language} · {course.project}
            </p>
            <h2 id={`course-${course.id}`}>{course.title}</h2>
            <ul style={{ display: 'grid', gap: 'var(--lb-space-4)', padding: 0 }}>
              {sets.map((set) => (
                <li key={set.id} style={{ listStyle: 'none' }}>
                  <article
                    className="lb-card"
                    style={{ display: 'grid', gap: 'var(--lb-space-3)' }}
                  >
                    <p className="lb-label">
                      {set.type} · {course.language}
                    </p>
                    <h3 style={{ margin: 0 }}>{set.title}</h3>
                    <div>
                      <Link
                        className="lb-btn"
                        to={`/practice/${setPath(set.type)}/${set.id}`}
                        aria-label={`open ${set.title}`}
                      >
                        open
                      </Link>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </main>
  )
}
