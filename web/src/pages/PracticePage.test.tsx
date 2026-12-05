import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

import { App } from '../App'
import { AuthProvider, refreshTokenKey } from '../auth'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const set = (id: number, courseId: number, type: string, title: string) => ({
  id,
  courseId,
  slug: `s-${id}`,
  type,
  title,
  payload: {},
})

const courses = [
  { id: 7, language: 'rust', project: 'redis-lite', title: 'Build redis-lite' },
  { id: 8, language: 'go', project: 'kv', title: 'Build kv' },
  { id: 9, language: 'go', project: 'empty', title: 'Build empty' },
]
const quizzes = [set(21, 8, 'quiz', 'go maps quiz'), set(20, 7, 'quiz', 'resp quiz')]
const flashcards = [set(30, 7, 'flashcard', 'resp cards')]

function setup(path: string, { failing = false, empty = false } = {}) {
  const mode = { failing }
  localStorage.setItem(refreshTokenKey, 'r')
  const fetchImpl = async (input: RequestInfo | URL) => {
    const url = new URL((input as Request).url)
    if (url.pathname.endsWith('/auth/refresh')) {
      return json({ accessToken: 'a', refreshToken: 'r2', expiresIn: 900 })
    }
    if (mode.failing) return json({ error: 'internal' }, 500)
    if (url.pathname.endsWith('/courses')) return json(courses)
    if (url.pathname.endsWith('/exercises')) {
      if (empty) return json([])
      return json(url.searchParams.get('type') === 'quiz' ? quizzes : flashcards)
    }
    const one = /\/exercises\/(\d+)$/.exec(url.pathname)
    if (one) {
      const found = [...quizzes, ...flashcards].find((e) => e.id === Number(one[1]))
      if (Number(one[1]) > 2 ** 31) return json({ error: 'invalid_request' }, 400)
      return found ? json(found) : json({ error: 'not_found' }, 404)
    }
    return json({}, 404)
  }
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider baseUrl="http://localhost/api/v1" fetchImpl={fetchImpl as typeof fetch}>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
  return mode
}

beforeEach(() => localStorage.clear())

describe('practice list', () => {
  it('shows a loading state first', async () => {
    setup('/practice')
    expect(screen.getByText('$ loading')).toBeInTheDocument()
    await screen.findByRole('heading', { name: 'Build redis-lite' })
  })

  it('groups quiz and flashcard sets by course and skips courses without sets', async () => {
    setup('/practice')

    await screen.findByRole('heading', { name: 'Build redis-lite' })
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings).toEqual(['Build redis-lite', 'Build kv'])
    const redis = screen.getByRole('region', { name: 'Build redis-lite' })
    expect(
      within(redis)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['resp quiz', 'resp cards'])
    const kv = screen.getByRole('region', { name: 'Build kv' })
    expect(within(kv).getByRole('heading', { level: 3 })).toHaveTextContent('go maps quiz')
  })

  it('links each set to its route', async () => {
    setup('/practice')
    await screen.findByRole('heading', { name: 'Build redis-lite' })

    expect(screen.getByRole('link', { name: 'open resp quiz' })).toHaveAttribute(
      'href',
      '/practice/quiz/20',
    )
    expect(screen.getByRole('link', { name: 'open resp cards' })).toHaveAttribute(
      'href',
      '/practice/flashcards/30',
    )
  })

  it('shows every set in a card with a label meta line', async () => {
    setup('/practice')
    const kv = await screen.findByRole('region', { name: 'Build kv' })
    const card = within(kv).getByRole('article')
    expect(card).toHaveClass('lb-card')
    expect(card).toHaveTextContent('quiz · go')
  })

  it('opens the set view when a set is selected', async () => {
    setup('/practice')
    await userEvent.click(await screen.findByRole('link', { name: 'open resp cards' }))

    expect(await screen.findByRole('heading', { name: 'resp cards' })).toBeInTheDocument()
  })

  it('shows an empty state without sets', async () => {
    setup('/practice', { empty: true })
    expect(await screen.findByText(/no quizzes or flashcards yet/)).toBeInTheDocument()
  })

  it('shows an error and loads again on retry', async () => {
    const mode = setup('/practice', { failing: true })
    expect(await screen.findByText(/could not reach the API/)).toBeInTheDocument()

    mode.failing = false
    await userEvent.click(screen.getByRole('button', { name: 'retry' }))
    expect(await screen.findByRole('heading', { name: 'Build redis-lite' })).toBeInTheDocument()
    expect(screen.queryByText(/could not reach the API/)).not.toBeInTheDocument()
  })
})

describe('practice set routes', () => {
  it('resolves a quiz and a flashcard set', async () => {
    setup('/practice/quiz/21')
    expect(await screen.findByRole('heading', { name: 'go maps quiz' })).toBeInTheDocument()
  })

  it('resolves a flashcard set on its own route', async () => {
    setup('/practice/flashcards/30')
    expect(await screen.findByRole('heading', { name: 'resp cards' })).toBeInTheDocument()
  })

  it('shows a not-found message for an unknown quiz id', async () => {
    setup('/practice/quiz/999')
    expect(await screen.findByText(/this quiz set does not exist/)).toBeInTheDocument()
  })

  it('does not find a quiz id on the flashcards route', async () => {
    setup('/practice/flashcards/21')
    expect(await screen.findByText(/this flashcard set does not exist/)).toBeInTheDocument()
  })

  it('shows a not-found message for a malformed id', async () => {
    setup('/practice/flashcards/abc')
    expect(await screen.findByText(/this flashcard set does not exist/)).toBeInTheDocument()
  })

  it('shows a not-found message for an id the API rejects', async () => {
    setup('/practice/quiz/99999999999')
    expect(await screen.findByText(/this quiz set does not exist/)).toBeInTheDocument()
  })

  it('shows an error when the API fails', async () => {
    setup('/practice/quiz/20', { failing: true })
    expect(await screen.findByText(/could not reach the API/)).toBeInTheDocument()
  })
})
