import { useEffect, useState } from 'react'

import { useAuth } from '../auth'
import type { components } from '../gen/api'
import { XpBar } from '../XpBar'

type Stats = components['schemas']['Stats']
type Lesson = components['schemas']['Lesson']
type Course = components['schemas']['Course']

type Today = { course: Course; lesson: Lesson } | 'none' | 'finished'
type State =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; stats: Stats; today: Today }

export function Dashboard() {
  const { api } = useAuth()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    const load = async (): Promise<State> => {
      const [stats, progress, courses] = await Promise.all([
        api.GET('/me/stats'),
        api.GET('/me/progress'),
        api.GET('/courses'),
      ])
      if (!stats.data || !progress.data || !courses.data) return { status: 'error' }
      const started = progress.data.courses
      const next = started.find((c) => c.nextLessonId !== null)
      const nextLessonId = next?.nextLessonId
      if (!next || nextLessonId == null) {
        return {
          status: 'ready',
          stats: stats.data,
          today: started.length === 0 ? 'none' : 'finished',
        }
      }
      const course = courses.data.find((c) => c.id === next.courseId)
      const lesson = await api.GET('/lessons/{id}', {
        params: { path: { id: nextLessonId } },
      })
      if (!course || !lesson.data) return { status: 'error' }
      return { status: 'ready', stats: stats.data, today: { course, lesson: lesson.data } }
    }
    load()
      .catch((): State => ({ status: 'error' }))
      .then((next) => {
        if (active) setState(next)
      })
    return () => {
      active = false
    }
  }, [api, attempt])

  const retry = () => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }

  return (
    <main className="page">
      <p className="lb-label">dashboard</p>
      <h1>today</h1>
      {state.status === 'loading' && <p role="status">$ loading</p>}
      {state.status === 'error' && (
        <div role="alert">
          <p className="fail">✗ fail: could not load your progress</p>
          <button type="button" className="lb-btn" onClick={retry}>
            retry
          </button>
        </div>
      )}
      {state.status === 'ready' && (
        <div style={{ display: 'grid', gap: 'var(--lb-space-6)' }}>
          <TodayCard today={state.today} />
          <XpBar
            level={state.stats.level}
            xp={state.stats.xpIntoLevel}
            target={state.stats.xpForNextLevel}
            streak={state.stats.streakDays}
            goalDone={state.stats.dailyGoal.done}
            goalTarget={state.stats.dailyGoal.target}
          />
        </div>
      )}
    </main>
  )
}

function TodayCard({ today }: { today: Today }) {
  if (today === 'none' || today === 'finished') {
    return (
      <article className="lb-lesson">
        <p className="lb-label">{today === 'none' ? 'no course yet' : 'all lessons done'}</p>
        <p className="lb-lesson__body">
          {today === 'none'
            ? 'Open a course in the plugin to start your first lesson.'
            : '✓ You finished every lesson you started. Open another course in the plugin.'}
        </p>
      </article>
    )
  }
  const { course, lesson } = today
  return (
    <article className="lb-lesson lb-lesson--current">
      <p className="lb-label">
        {course.language} · {course.project} · lesson {String(lesson.order).padStart(2, '0')} ·{' '}
        {lesson.minutes} min
      </p>
      <h2 className="lb-lesson__title">{lesson.title}</h2>
      <p className="lb-lesson__body">Open this lesson in the plugin to start it.</p>
      <div className="lb-lesson__foot">
        <span>{lesson.xp} xp</span>
        <span>$ open in the plugin</span>
      </div>
    </article>
  )
}
