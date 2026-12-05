import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

import { App } from '../App'
import { AuthProvider, refreshTokenKey } from '../auth'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const lesson = (id: number, order: number, title: string) => ({
  id,
  courseId: 7,
  slug: `l-${id}`,
  order,
  title,
  minutes: 5,
  body: '',
  ownedFiles: [],
  starterFiles: {},
  testFiles: {},
  hints: [],
  failureExplanations: [],
})

// Returned out of order to prove the page sorts by `order`.
const lessons = [
  lesson(13, 3, 'third'),
  lesson(11, 1, 'first'),
  lesson(14, 4, 'fourth'),
  lesson(12, 2, 'second'),
  lesson(15, 5, 'fifth'),
]
const courses = [{ id: 7, language: 'rust', project: 'redis-lite', title: 'Build redis-lite' }]

function setup(
  path: string,
  { progress, lessonStatus = 200 }: { progress?: unknown; lessonStatus?: number } = {},
) {
  localStorage.setItem(refreshTokenKey, 'r')
  const fetchImpl = async (input: RequestInfo | URL) => {
    const p = new URL((input as Request).url).pathname
    if (p.endsWith('/auth/refresh')) {
      return json({ accessToken: 'a', refreshToken: 'r2', expiresIn: 900 })
    }
    if (p.endsWith('/lessons')) {
      return lessonStatus === 200 ? json(lessons) : json({ error: 'not_found' }, lessonStatus)
    }
    if (p.endsWith('/me/progress')) {
      return json(
        progress ?? {
          courses: [{ courseId: 7, nextLessonId: 13, completedLessons: 2, totalLessons: 5 }],
          completedLessonIds: [11, 12],
        },
      )
    }
    if (p.endsWith('/courses')) return json(courses)
    return json({}, 404)
  }
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider baseUrl="http://localhost/api/v1" fetchImpl={fetchImpl as typeof fetch}>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => localStorage.clear())

describe('course page', () => {
  it('lists lessons in order, marks finished and current, hides the later ones', async () => {
    setup('/course/7')

    expect(await screen.findByRole('heading', { name: 'Build redis-lite' })).toBeInTheDocument()
    const items = within(screen.getByRole('list', { name: 'lessons' })).getAllByRole('listitem')
    expect(items.map((i) => within(i).getByRole('heading').textContent)).toEqual([
      'first',
      'second',
      'third',
    ])
    expect(items[0]).toHaveTextContent('✓ done')
    expect(items[1]).toHaveTextContent('✓ done')
    expect(items[2]).not.toHaveTextContent('✓')
    expect(items[2]).toHaveTextContent('current')
    expect(items[2]).toHaveAttribute('aria-current', 'step')
    expect(items[0]).not.toHaveAttribute('aria-current')
    expect(items[1]).not.toHaveAttribute('aria-current')
    expect(screen.queryByText('fourth')).not.toBeInTheDocument()
    expect(screen.getByText('2 more lessons to come')).toBeInTheDocument()
  })

  it('shows the path as numbered step cards with a hue per state and tokens only', async () => {
    setup('/course/7')
    await screen.findByRole('heading', { name: 'Build redis-lite' })

    const items = within(screen.getByRole('list', { name: 'lessons' })).getAllByRole('listitem')
    expect(items.map((i) => i.querySelector('.lb-steps__no')?.textContent)).toEqual([
      '01',
      '02',
      '03',
    ])
    expect(items.every((i) => i.classList.contains('lb-steps__item'))).toBe(true)
    expect(items[0]).toHaveClass('lb-hue--string')
    expect(items[2]).toHaveClass('lb-hue--accent')
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('lb-display')
    expect(document.querySelector('.lb-band')).not.toBeNull()
    expect(document.querySelector('[style]')).toBeNull()
    expect(document.querySelector('.lb-lesson')).toBeNull()
  })

  it('starts at the first open lesson without recorded progress', async () => {
    setup('/course/7', { progress: { courses: [], completedLessonIds: [] } })

    await screen.findByRole('heading', { name: 'Build redis-lite' })
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText('4 more lessons to come')).toBeInTheDocument()
  })

  it('falls back to the first open lesson when progress names an unknown lesson', async () => {
    setup('/course/7', {
      progress: {
        courses: [{ courseId: 7, nextLessonId: 999, completedLessons: 1, totalLessons: 5 }],
        completedLessonIds: [11],
      },
    })

    await screen.findByRole('heading', { name: 'Build redis-lite' })
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('3 more lessons to come')).toBeInTheDocument()
  })

  it('shows every lesson and no upcoming count for a finished course', async () => {
    setup('/course/7', {
      progress: {
        courses: [{ courseId: 7, nextLessonId: null, completedLessons: 5, totalLessons: 5 }],
        completedLessonIds: [11, 12, 13, 14, 15],
      },
    })

    await screen.findByRole('heading', { name: 'Build redis-lite' })
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    expect(screen.queryByText(/more lessons/)).not.toBeInTheDocument()
  })

  it('shows the title and the plugin instruction for a selected lesson', async () => {
    setup('/course/7')
    await screen.findByRole('heading', { name: 'Build redis-lite' })

    await userEvent.click(screen.getByRole('button', { name: 'select second' }))

    const panel = screen.getByRole('region', { name: 'second' })
    expect(panel).toHaveTextContent(/open this lesson in the loopback plugin/i)
    await userEvent.click(screen.getByRole('button', { name: 'hide second' }))
    expect(screen.queryByRole('region', { name: 'second' })).not.toBeInTheDocument()
  })

  it('shows a not-found message for an unknown course', async () => {
    setup('/course/99', { lessonStatus: 404 })

    expect(await screen.findByText(/this course does not exist/)).toBeInTheDocument()
  })

  it('shows an error when the API fails', async () => {
    setup('/course/7', { lessonStatus: 500 })

    expect(await screen.findByText(/could not reach the API/)).toBeInTheDocument()
  })
})
