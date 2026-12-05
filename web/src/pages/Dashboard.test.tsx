import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

import { App } from '../App'
import { AuthProvider, refreshTokenKey } from '../auth'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const stats = {
  xp: 340,
  level: 3,
  xpIntoLevel: 340,
  xpForNextLevel: 500,
  streakDays: 7,
  dailyGoal: { done: 0, target: 1 },
}
const course = { id: 2, language: 'rust', project: 'redis-lite', title: 'redis-lite' }
const lesson = {
  id: 9,
  courseId: 2,
  slug: 'parse',
  order: 4,
  title: 'parse a simple string',
  minutes: 5,
}
const progress = (nextLessonId: number | null, started = true) => ({
  courses: started ? [{ courseId: 2, nextLessonId, completedLessons: 3, totalLessons: 8 }] : [],
  completedLessonIds: [],
})

type Routes = Record<string, () => Response>

function setup(routes: Routes) {
  const fetchImpl = async (input: RequestInfo | URL) => {
    const path = new URL((input as Request).url).pathname.replace('/api/v1', '')
    if (path === '/auth/refresh') {
      return json({ accessToken: 'a', refreshToken: 'r', expiresIn: 900 })
    }
    return (routes[path] ?? (() => json({}, 404)))()
  }
  localStorage.setItem(refreshTokenKey, 'r0')
  render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider baseUrl="http://localhost/api/v1" fetchImpl={fetchImpl as typeof fetch}>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

const ok = (nextLessonId: number | null, started = true): Routes => ({
  '/me/stats': () => json(stats),
  '/me/progress': () => json(progress(nextLessonId, started)),
  '/courses': () => json([course]),
  '/lessons/9': () => json(lesson),
})

beforeEach(() => localStorage.clear())

describe('dashboard', () => {
  it('shows a loading state first', async () => {
    setup(ok(9))

    expect(await screen.findByRole('status')).toHaveTextContent('loading')
    await screen.findByText('340 / 500 xp')
  })

  it("shows today's lesson card with the plugin instruction", async () => {
    setup(ok(9))

    expect(
      await screen.findByRole('heading', { name: 'parse a simple string' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/rust · redis-lite · lesson 04 · 5 min/)).toBeInTheDocument()
    expect(screen.queryByText('50 xp')).not.toBeInTheDocument()
    expect(screen.getByText(/open this lesson in the plugin/i)).toBeInTheDocument()
    expect(document.querySelector('.lb-lesson--current')).not.toBeNull()
  })

  it('shows a hero band with the date, the lesson card and a link to the course path', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 5, 12))
    try {
      setup(ok(9))

      await screen.findByRole('heading', { name: 'parse a simple string' })
      const hero = screen
        .getByRole('heading', { level: 1, name: 'today' })
        .closest('.lb-band') as HTMLElement
      expect(screen.getByRole('heading', { level: 1 })).toHaveClass('lb-display')
      expect(hero).toHaveTextContent('2026-12-05')
      expect(hero.querySelector('.lb-lesson--current')).not.toBeNull()
      expect(within(hero).getByRole('link', { name: 'see the course path' })).toHaveAttribute(
        'href',
        '/course/2',
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('puts the XP bar in its own progress band and uses tokens only', async () => {
    setup(ok(9))

    const band = (await screen.findByRole('heading', { name: 'progress' })).closest('.lb-band')
    expect(band?.querySelector('.lb-xp')).not.toBeNull()
    expect(document.querySelectorAll('.lb-band')).toHaveLength(2)
    expect(document.querySelector('[style]')).toBeNull()
  })

  it('offers no course link without a lesson to do', async () => {
    setup(ok(null, false))

    await screen.findByText(/open a course in the plugin/i)
    expect(screen.queryByRole('link', { name: 'see the course path' })).not.toBeInTheDocument()
  })

  it('shows level, xp, streak and daily goal from the stats', async () => {
    setup(ok(9))

    expect(await screen.findByText('340 / 500 xp')).toBeInTheDocument()
    expect(screen.getByText('level 3')).toBeInTheDocument()
    expect(screen.getByText('7-day streak')).toBeInTheDocument()
    expect(screen.getByText('daily goal 0 / 1')).toBeInTheDocument()
    expect(document.querySelectorAll('.lb-xp__seg--on')).toHaveLength(14)
  })

  it('shows an empty state when no course was started', async () => {
    setup(ok(null, false))

    expect(await screen.findByText(/open a course in the plugin/i)).toBeInTheDocument()
    expect(screen.getByText('340 / 500 xp')).toBeInTheDocument()
  })

  it('shows a finished state when every started course is done', async () => {
    setup(ok(null))

    expect(await screen.findByText(/finished every lesson/i)).toBeInTheDocument()
  })

  it('marks a reached daily goal', async () => {
    setup({ ...ok(9), '/me/stats': () => json({ ...stats, dailyGoal: { done: 1, target: 1 } }) })

    expect(await screen.findByText('✓ daily goal 1 / 1')).toBeInTheDocument()
  })

  it('shows an error and loads again on retry', async () => {
    let fail = true
    setup({ ...ok(9), '/me/stats': () => (fail ? json({ error: 'x' }, 500) : json(stats)) })

    expect(await screen.findByText(/✗ fail: could not load/)).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'retry' }))

    expect(await screen.findByText('340 / 500 xp')).toBeInTheDocument()
  })

  it('shows an error when the lesson cannot be loaded', async () => {
    setup({ ...ok(9), '/lessons/9': () => json({ error: 'x' }, 500) })

    expect(await screen.findByText(/✗ fail: could not load/)).toBeInTheDocument()
  })
})
