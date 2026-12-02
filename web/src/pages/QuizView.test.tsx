import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { isCorrect, QuizView, readQuestions } from './QuizView'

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
    render(<QuizView title="slices" payload={{ questions }} />)
    expect(screen.getByRole('heading', { name: 'len(nil)?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^\$ 0$/ }))
    expect(screen.getByText(/✓ pass: A nil slice has length 0/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'next' }))
    expect(screen.getByRole('heading', { name: 'cap(nil)?' })).toBeInTheDocument()
  })

  it('shows fail with expected and got, and ignores a second answer', async () => {
    const user = userEvent.setup()
    render(<QuizView title="slices" payload={{ questions }} />)
    await user.click(screen.getByRole('button', { name: /^\$ -1$/ }))
    expect(screen.getByText(/✗ fail: A nil slice has length 0/)).toBeInTheDocument()
    expect(screen.getByText('expected:')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^\$ 0$/ })).toBeDisabled()
  })

  it('shows the score after the last question and retries', async () => {
    const user = userEvent.setup()
    render(<QuizView title="slices" payload={{ questions }} />)
    await user.click(screen.getByRole('button', { name: /^\$ 0$/ }))
    await user.click(screen.getByRole('button', { name: 'next' }))
    await user.click(screen.getByRole('button', { name: /^\$ 1$/ }))
    await user.click(screen.getByRole('button', { name: 'finish' }))
    expect(screen.getByText('score: 1 / 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'retry' }))
    expect(screen.getByRole('heading', { name: 'len(nil)?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^\$ 0$/ }))
    expect(screen.queryByText(/score/)).not.toBeInTheDocument()
  })

  it('shows an error for an invalid payload', () => {
    render(<QuizView title="slices" payload={{}} />)
    expect(screen.getByText(/no valid questions/)).toBeInTheDocument()
  })
})
