import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { MemoryRouter, Route, Routes } from 'react-router'

import { AuthProvider, refreshTokenKey } from '../auth'
import { isCorrect, QuizView, readQuestions } from './QuizView'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

type Call = { path: string; body: unknown }

/** Renders the quiz with a fetch mock that answers each attempt post with `reply`. */
function renderQuiz(
  payload: { [key: string]: unknown },
  reply: () => Response = () => json({}, 201),
) {
  localStorage.setItem(refreshTokenKey, 'r')
  const calls: Call[] = []
  const fetchImpl = async (input: RequestInfo | URL) => {
    const request = input as Request
    const path = new URL(request.url).pathname
    if (path.endsWith('/auth/refresh')) {
      return json({ accessToken: 'a', refreshToken: 'r2', expiresIn: 900 })
    }
    calls.push({ path, body: await request.json() })
    return reply()
  }
  render(
    <MemoryRouter initialEntries={['/quiz']}>
      <AuthProvider baseUrl="http://localhost/api/v1" fetchImpl={fetchImpl as typeof fetch}>
        <Routes>
          <Route path="/quiz" element={<QuizView id={21} title="slices" payload={payload} />} />
          <Route path="/login" element={<p>login page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
  return calls
}

beforeEach(() => localStorage.clear())

const questions = [
  {
    prompt: 'len(nil)?',
    choices: ['0', '-1', 'panic'],
    answer: 0,
    explanation: 'A nil slice has length 0.',
  },
  {
    prompt: 'cap(nil)?',
    choices: ['1', '0'],
    answer: 1,
    explanation: 'A nil slice has capacity 0.',
  },
]

describe('answer checking', () => {
  it('compares the index with the answer', () => {
    expect(isCorrect(questions[0], 0)).toBe(true)
    expect(isCorrect(questions[0], 1)).toBe(false)
  })

  it('rejects payloads that are not quizzes', () => {
    expect(readQuestions({})).toBeUndefined()
    expect(readQuestions({ questions: [] })).toBeUndefined()
    expect(readQuestions({ questions: [{ ...questions[0], answer: 5 }] })).toBeUndefined()
    expect(readQuestions({ questions: [{ ...questions[0], choices: ['a'] }] })).toBeUndefined()
    expect(readQuestions({ questions })).toEqual(questions)
  })
})

describe('QuizView', () => {
  it('shows pass with the explanation, then the next question', async () => {
    const user = userEvent.setup()
    renderQuiz({ questions })
    expect(screen.getByText('▸ question 1 of 2')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'len(nil)?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^\$ 0$/ }))
    expect(screen.getByText(/✓ pass: A nil slice has length 0/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'next' }))
    expect(screen.getByRole('heading', { name: 'cap(nil)?' })).toBeInTheDocument()
  })

  it('shows fail with expected and got, and ignores a second answer', async () => {
    const user = userEvent.setup()
    renderQuiz({ questions })
    await user.click(screen.getByRole('button', { name: /^\$ -1$/ }))
    expect(screen.getByText(/✗ fail: A nil slice has length 0/)).toBeInTheDocument()
    expect(screen.getByText('expected:')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^\$ 0$/ })).toBeDisabled()
  })

  it('shows the score after the last question and retries', async () => {
    const user = userEvent.setup()
    renderQuiz({ questions })
    await user.click(screen.getByRole('button', { name: /^\$ 0$/ }))
    await user.click(screen.getByRole('button', { name: 'next' }))
    await user.click(screen.getByRole('button', { name: /^\$ 1$/ }))
    await user.click(screen.getByRole('button', { name: 'finish' }))
    expect(screen.getByText('score: 1 / 2')).toBeInTheDocument()
    expect(screen.getByText('score: 1 / 2').parentElement).toHaveClass('lb-check__row--warn')
    await user.click(screen.getByRole('button', { name: 'retry' }))
    expect(screen.getByRole('heading', { name: 'len(nil)?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^\$ 0$/ }))
    expect(screen.queryByText(/score/)).not.toBeInTheDocument()
  })

  async function finish(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: /^\$ 0$/ }))
    await user.click(screen.getByRole('button', { name: 'next' }))
    await user.click(screen.getByRole('button', { name: /^\$ 0$/ }))
    await user.click(screen.getByRole('button', { name: 'finish' }))
  }

  it('posts the choices and the score when the quiz is finished', async () => {
    const user = userEvent.setup()
    const calls = renderQuiz({ questions })
    await finish(user)
    expect(await screen.findByText('✓ result saved')).toBeInTheDocument()
    expect(calls).toEqual([
      {
        path: '/api/v1/exercises/21/attempts',
        body: { answers: { choices: [0, 1], score: 2, total: 2 } },
      },
    ])
  })

  it('keeps the result and posts it again after a failure', async () => {
    const user = userEvent.setup()
    let status = 500
    const calls = renderQuiz({ questions }, () => json({}, status))
    await finish(user)
    expect(await screen.findByText('✗ fail: could not save your result')).toBeInTheDocument()
    expect(screen.getByText('score: 2 / 2')).toBeInTheDocument()

    status = 201
    await user.click(screen.getByRole('button', { name: 'send again' }))
    expect(await screen.findByText('✓ result saved')).toBeInTheDocument()
    expect(calls).toHaveLength(2)
    expect(calls[1]).toEqual(calls[0])
  })

  it('goes to the login page on a 401', async () => {
    const user = userEvent.setup()
    renderQuiz({ questions }, () => json({}, 401))
    await finish(user)
    expect(await screen.findByText('login page')).toBeInTheDocument()
  })

  it('shows an error for an invalid payload', () => {
    renderQuiz({})
    expect(screen.getByText(/no valid questions/)).toBeInTheDocument()
  })
})
