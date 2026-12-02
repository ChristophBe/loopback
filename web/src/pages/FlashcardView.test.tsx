import { render, screen } from '@testing-library/react'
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
]

function setup(path: string) {
  localStorage.setItem(refreshTokenKey, 'r')
  const fetchImpl = async (input: RequestInfo | URL) => {
    const url = new URL((input as Request).url)
    if (url.pathname.endsWith('/auth/refresh')) {
      return json({ accessToken: 'a', refreshToken: 'r2', expiresIn: 900 })
    }
    if (url.pathname.endsWith('/exercises')) return json(sets)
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
  })

  it('repeats only the not-known cards', async () => {
    setup('/practice/flashcards/30')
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
