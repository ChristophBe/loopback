import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

import { App } from '../App'
import { AuthProvider, refreshTokenKey } from '../auth'
import { readCards } from './FlashcardView'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const cards = [
  { front: 'What is dropped at scope end?', back: 'The owned value.' },
  { front: 'What does len(nil) return?', back: '0' },
  { front: 'What is a rune?', back: 'An int32.' },
]
const sets = [
  {
    id: 30,
    courseId: 7,
    slug: 'c',
    type: 'flashcard',
    title: 'ownership cards',
    payload: { cards },
  },
  { id: 31, courseId: 7, slug: 'd', type: 'flashcard', title: 'broken cards', payload: {} },
  { id: 50, courseId: 7, slug: 'q', type: 'quiz', title: 'a quiz', payload: {} },
]

type Call = { path: string; body: unknown }

function setup(path: string, reply: () => Response = () => json({}, 201)) {
  localStorage.setItem(refreshTokenKey, 'r')
  const calls: Call[] = []
  const fetchImpl = async (input: RequestInfo | URL) => {
    const url = new URL((input as Request).url)
    if (url.pathname.endsWith('/auth/refresh')) {
      return json({ accessToken: 'a', refreshToken: 'r2', expiresIn: 900 })
    }
    if (url.pathname.endsWith('/exercises')) return json({ error: 'unexpected list request' }, 500)
    const one = /\/exercises\/(\d+)$/.exec(url.pathname)
    if (one) {
      const set = sets.find((s) => s.id === Number(one[1]))
      return set ? json(set) : json({ error: 'not_found' }, 404)
    }
    if (url.pathname.endsWith('/attempts')) {
      calls.push({ path: url.pathname, body: await (input as Request).json() })
      return reply()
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
  return calls
}

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }))

beforeEach(() => localStorage.clear())

describe('flashcard view', () => {
  it('shows the front first and reveals the back on request', async () => {
    setup('/practice/flashcards/30')

    expect(await screen.findByText('What is dropped at scope end?')).toBeInTheDocument()
    expect(screen.getByText(/card 1 of 3/)).toBeInTheDocument()
    expect(screen.queryByText('The owned value.')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'known' })).not.toBeInTheDocument()

    await click('show answer')

    expect(screen.getByText('The owned value.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'known' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'not known' })).toBeInTheDocument()
  })

  it('records each card and shows the counts after the last one', async () => {
    setup('/practice/flashcards/30')
    await screen.findByText('What is dropped at scope end?')

    await click('show answer')
    await click('known')
    expect(screen.getByText('What does len(nil) return?')).toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()
    await click('show answer')
    await click('not known')
    await click('show answer')
    await click('not known')

    const result = screen.getByRole('region', { name: 'result' })
    expect(result).toHaveTextContent('✓ 1 known')
    expect(result).toHaveTextContent('✗ 2 not known')
    expect(within(result).getByText('✗ 2 not known')).toHaveClass('lb-check__row--fail')
  })

  it('repeats only the not-known cards', async () => {
    const calls = setup('/practice/flashcards/30')
    await screen.findByText('What is dropped at scope end?')
    await click('show answer')
    await click('known')
    await click('show answer')
    await click('not known')
    await click('show answer')
    await click('known')

    await click('repeat not known')

    expect(screen.getByText('What does len(nil) return?')).toBeInTheDocument()
    expect(screen.getByText(/card 1 of 1/)).toBeInTheDocument()
    await click('show answer')
    await click('known')
    expect(screen.getByRole('region', { name: 'result' })).toHaveTextContent('✓ 1 known')
    expect(screen.getByRole('region', { name: 'result' })).toHaveTextContent('✓ 0 not known')
    expect(screen.queryByRole('button', { name: 'repeat not known' })).not.toBeInTheDocument()
    // Only the full round was posted.
    expect(calls).toHaveLength(1)
  })

  it('starts over with all cards', async () => {
    setup('/practice/flashcards/30')
    await screen.findByText('What is dropped at scope end?')
    for (let i = 0; i < 3; i++) {
      await click('show answer')
      await click('known')
    }

    await click('start over')

    expect(screen.getByText(/card 1 of 3/)).toBeInTheDocument()
  })

  async function finishWithOneMiss() {
    await screen.findByText('What is dropped at scope end?')
    await click('show answer')
    await click('known')
    await click('show answer')
    await click('not known')
    await click('show answer')
    await click('known')
  }

  it('posts the known and not-known cards when the set is finished', async () => {
    const calls = setup('/practice/flashcards/30')
    await finishWithOneMiss()
    expect(await screen.findByText('✓ result saved')).toBeInTheDocument()
    expect(calls).toEqual([
      {
        path: '/api/v1/exercises/30/attempts',
        body: { answers: { known: [cards[0], cards[2]], notKnown: [cards[1]] } },
      },
    ])
  })

  it('keeps the result and posts it again after a failure', async () => {
    let status = 500
    const calls = setup('/practice/flashcards/30', () => json({}, status))
    await finishWithOneMiss()
    expect(await screen.findByText('✗ fail: could not save your result')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'result' })).toHaveTextContent('✗ 1 not known')

    status = 201
    await click('send again')
    expect(await screen.findByText('✓ result saved')).toBeInTheDocument()
    expect(calls).toHaveLength(2)
    expect(calls[1]).toEqual(calls[0])
  })

  it('goes to the login page on a 401', async () => {
    setup('/practice/flashcards/30', () => json({}, 401))
    await finishWithOneMiss()
    expect(await screen.findByRole('heading', { name: 'login' })).toBeInTheDocument()
  })

  it.each(['/practice/flashcards/99', '/practice/flashcards/abc', '/practice/flashcards/50'])(
    'says so when %s does not exist or is not a flashcard set',
    async (path) => {
      setup(path)
      expect(
        await screen.findByRole('heading', { name: 'flashcard not found' }),
      ).toBeInTheDocument()
    },
  )

  it('reports a set without cards', async () => {
    setup('/practice/flashcards/31')
    expect(await screen.findByText('✗ fail: this set has no cards')).toBeInTheDocument()
  })
})

describe('readCards', () => {
  it('rejects empty and malformed card lists', () => {
    expect(readCards({ cards: [] })).toBeUndefined()
    expect(readCards({ cards: [{ front: 'a' }] })).toBeUndefined()
    expect(readCards({ cards: [null] })).toBeUndefined()
    expect(readCards({ cards })).toEqual(cards)
  })
})
