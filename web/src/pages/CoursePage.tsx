import { useEffect, useState } from 'react'
import { useParams } from 'react-router'

import { useAuth } from '../auth'
import type { components } from '../gen/api'

type Lesson = components['schemas']['Lesson']
type Course = components['schemas']['Course']

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'notFound' }
  | { status: 'ready'; course?: Course; lessons: Lesson[]; done: Set<number>; currentId?: number }

/**
 * Splits the lessons into the ones to show and the number of upcoming ones.
 * Lessons after the current one stay hidden. A finished course shows all.
 */
export function visibleLessons(lessons: Lesson[], currentId: number | undefined) {
  const current = lessons.find((l) => l.id === currentId)
  if (!current) return { shown: lessons, upcoming: 0 }
  const shown = lessons.filter((l) => l.order <= current.order)
  return { shown, upcoming: lessons.length - shown.length }
}

function Failure({ notFound }: { notFound: boolean }) {
  return (
    <main className="page">
      <p className="lb-label">course</p>
      <h1>{notFound ? 'course not found' : 'course'}</h1>
      <p className="fail">
        {notFound ? '✗ fail: this course does not exist' : '✗ fail: could not reach the API'}
      </p>
    </main>
  )
}

export function CoursePage() {
  const { id } = useParams()
  const courseId = Number(id)
  if (!/^[1-9]\d*$/.test(id ?? '')) return <Failure notFound />
  // The key starts a fresh page state for every course.
  return <CourseLessons key={courseId} courseId={courseId} />
}

function CourseLessons({ courseId }: { courseId: number }) {
  const { api } = useAuth()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [selectedId, setSelectedId] = useState<number>()

  useEffect(() => {
    let active = true
    Promise.all([
      api.GET('/courses/{id}/lessons', { params: { path: { id: courseId } } }),
      api.GET('/me/progress'),
      api.GET('/courses'),
    ])
      .then(([lessons, progress, courses]) => {
        if (!active) return
        if (lessons.response.status === 404) return setState({ status: 'notFound' })
        if (!lessons.data || !progress.data) return setState({ status: 'error' })
        const sorted = [...lessons.data].sort((a, b) => a.order - b.order)
        const done = new Set(progress.data.completedLessonIds)
        const position = progress.data.courses.find((c) => c.courseId === courseId)
        // Without usable progress the course starts at its first open lesson.
        const next = position?.nextLessonId
        const currentId =
          next === null || sorted.some((l) => l.id === next)
            ? (next ?? undefined)
            : sorted.find((l) => !done.has(l.id))?.id
        setState({
          status: 'ready',
          course: courses.data?.find((c) => c.id === courseId),
          lessons: sorted,
          done,
          currentId,
        })
      })
      .catch(() => {
        if (active) setState({ status: 'error' })
      })
    return () => {
      active = false
    }
  }, [api, courseId])

  if (state.status === 'loading') {
    return (
      <main className="page">
        <p>$ loading</p>
      </main>
    )
  }
  if (state.status !== 'ready') return <Failure notFound={state.status === 'notFound'} />

  const { course, lessons, done, currentId } = state
  const { shown, upcoming } = visibleLessons(lessons, currentId)
  const selected = shown.find((l) => l.id === selectedId)
  const label = course ? `${course.language} · ${course.project}` : 'course'

  return (
    <main>
      <section className="lb-band lb-hue--accent" aria-labelledby="course-title">
        <div className="lb-band__head">
          <span className="lb-band__rule" />
          <p className="lb-label">{label}</p>
          <h1 id="course-title" className="lb-display">
            {course?.title ?? 'course'}
          </h1>
        </div>
        <div className="lb-band__body">
          <ol className="lb-steps" aria-label="lessons">
            {shown.map((lesson) => {
              const finished = done.has(lesson.id)
              const current = lesson.id === currentId
              const open = lesson.id === selectedId
              return (
                <li
                  key={lesson.id}
                  className={`lb-steps__item ${finished ? 'lb-hue--string' : 'lb-hue--accent'}`}
                  aria-current={current ? 'step' : undefined}
                >
                  <p className="lb-steps__no">{String(lesson.order).padStart(2, '0')}</p>
                  <p className="lb-label">{lesson.minutes} min</p>
                  <h2 className="lb-lesson__title">{lesson.title}</h2>
                  {(finished || current) && (
                    <p className={finished ? 'lb-lesson__xp--done' : undefined}>
                      {finished ? '✓ done' : ''}
                      {current ? ' · current' : ''}
                    </p>
                  )}
                  <button
                    type="button"
                    className={current ? 'lb-btn lb-btn--primary' : 'lb-btn'}
                    aria-expanded={open}
                    aria-label={`${open ? 'hide' : 'select'} ${lesson.title}`}
                    onClick={() => setSelectedId(open ? undefined : lesson.id)}
                  >
                    {open ? 'hide' : 'select'}
                  </button>
                </li>
              )
            })}
          </ol>
          {upcoming > 0 && <p className="lb-label">{upcoming} more lessons to come</p>}
          {selected && (
            <section aria-labelledby="selected-lesson" className="lb-card">
              <p className="lb-label">selected lesson</p>
              <h2 id="selected-lesson" className="lb-lesson__title">
                {selected.title}
              </h2>
              <p>
                <span className="lb-prompt__glyph">$</span> Open this lesson in the loopback plugin
                in your IDE to solve it.
              </p>
            </section>
          )}
        </div>
      </section>
    </main>
  )
}
