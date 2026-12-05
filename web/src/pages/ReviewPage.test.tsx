import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

import { App } from '../App'
import { AuthProvider, refreshTokenKey } from '../auth'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const review = {
  id: 40,
  courseId: 7,
  slug: 'leaky-handler',
  type: 'review',
  title: 'leaky handler',
  payload: {
    id: 'leaky-handler',
    type: 'review',
    code: { language: 'go', source: 'a := 1\nb := 2\nc := 3\n' },
    flaggedLines: [
      { line: 2, note: 'b leaks' },
      { line: 3, note: 'c leaks' },
    ],
  },
}

type Call = { path: string; body: unknown }

function setup(
  path: string,
  {
    failing = false,
    list = [review, { ...review, id: 41, type: 'quiz' }],
    onPost = () => json({ id: 1, exerciseId: 40, createdAt: '2026-01-01T00:00:00Z' }, 201),
  }: { failing?: boolean; list?: unknown[]; onPost?: () => Response } = {},
) {
  const calls: Call[] = []
  localStorage.setItem(refreshTokenKey, 'r')
  const requests: URL[] = []
  const fetchImpl = async (input: RequestInfo | URL) => {
    const request = input as Request
    const url = new URL(request.url)
    if (url.pathname.endsWith('/auth/refresh')) {
      return json({ accessToken: 'a', refreshToken: 'r2', expiresIn: 900 })
    }
    if (request.method === 'POST') {
      calls.push({ path: url.pathname, body: await request.clone().json() })
      return onPost()
    }
    requests.push(url)
    if (failing) return json({ error: 'internal' }, 500)
    const one = /\/exercises\/(\d+)$/.exec(url.pathname)
    if (one) {
      const found = list.find((e) => (e as { id: number }).id === Number(one[1]))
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
  return Object.assign(requests, { calls })
}

beforeEach(() => localStorage.clear())

describe('review page', () => {
  it('loads the review by id and shows its code', async () => {
    const requests = setup('/review/40')

    expect(await screen.findByRole('heading', { name: 'leaky handler' })).toBeInTheDocument()
    expect(requests.map((r) => r.pathname)).toEqual(['/api/v1/exercises/40'])
    expect(screen.getAllByRole('button', { name: /^line \d$/ })).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'line 2' })).toHaveTextContent('b := 2')
  })

  it('toggles lines on and off', async () => {
    setup('/review/40')
    const line = await screen.findByRole('button', { name: 'line 2' })

    await userEvent.click(line)
    expect(line).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(line)
    expect(line).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows the result after submit: verdicts, notes, score', async () => {
    setup('/review/40')
    const container = document.body
    await userEvent.click(await screen.findByRole('button', { name: 'line 1' }))
    await userEvent.click(screen.getByRole('button', { name: 'line 2' }))
    await userEvent.click(screen.getByRole('button', { name: 'submit' }))

    expect(screen.getByText('✗ 1 / 2 bad lines found')).toBeInTheDocument()
    expect(screen.getByText('✓ found: 2')).toBeInTheDocument()
    expect(screen.getByText('✗ missed: 3')).toBeInTheDocument()
    expect(screen.getByText('✗ not a problem: 1')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'submit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'line 1' })).toBeNull()

    const verdict = (n: number) =>
      [...container.querySelectorAll('.lb-code__line')][n - 1].className
    expect(verdict(1)).toContain('lb-code__line--wrong')
    expect(verdict(2)).toContain('lb-code__line--right')
    expect(verdict(3)).toContain('lb-code__line--wrong')
    // both flagged lines show their note, the unflagged one does not
    expect(container.querySelectorAll('.lb-code__note')).toHaveLength(2)
    expect(screen.getByText('b leaks')).toBeInTheDocument()
    expect(screen.getByText('c leaks')).toBeInTheDocument()
  })

  it('posts the selected lines and the score once', async () => {
    const requests = setup('/review/40')
    await userEvent.click(await screen.findByRole('button', { name: 'line 3' }))
    await userEvent.click(screen.getByRole('button', { name: 'line 1' }))
    await userEvent.click(screen.getByRole('button', { name: 'submit' }))

    expect(await screen.findByText('✓ result saved')).toBeInTheDocument()
    expect(requests.calls).toEqual([
      {
        path: '/api/v1/exercises/40/attempts',
        body: { answers: { selectedLines: [1, 3], correct: [3], wrong: [1], missed: [2] } },
      },
    ])
  })

  it('keeps the result and posts it again after a failure', async () => {
    let status = 500
    const requests = setup('/review/40', { onPost: () => json({}, status) })
    await userEvent.click(await screen.findByRole('button', { name: 'submit' }))
    expect(await screen.findByText('✗ fail: could not save your result')).toBeInTheDocument()
    expect(screen.getByText('✗ 0 / 2 bad lines found')).toBeInTheDocument()

    status = 201
    await userEvent.click(screen.getByRole('button', { name: 'send again' }))
    expect(await screen.findByText('✓ result saved')).toBeInTheDocument()
    expect(requests.calls).toHaveLength(2)
    expect(requests.calls[1]).toEqual(requests.calls[0])
  })

  it('goes to the login page on a 401', async () => {
    setup('/review/40', { onPost: () => json({}, 401) })
    await userEvent.click(await screen.findByRole('button', { name: 'submit' }))
    expect(await screen.findByRole('heading', { name: 'login' })).toBeInTheDocument()
  })

  it('retries with a fresh selection', async () => {
    setup('/review/40')
    await userEvent.click(await screen.findByRole('button', { name: 'line 1' }))
    await userEvent.click(screen.getByRole('button', { name: 'submit' }))
    await userEvent.click(screen.getByRole('button', { name: 'retry' }))

    expect(screen.getByRole('button', { name: 'submit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'line 1' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('scores an empty submission', async () => {
    setup('/review/40')
    await userEvent.click(await screen.findByRole('button', { name: 'submit' }))

    expect(screen.getByText('✗ 0 / 2 bad lines found')).toHaveClass('fail')
    expect(screen.getByText('✓ found: none')).toBeInTheDocument()
    expect(screen.getByText('✗ missed: 2, 3')).toBeInTheDocument()
  })

  it('scores a perfect review', async () => {
    setup('/review/40')
    await userEvent.click(await screen.findByRole('button', { name: 'line 2' }))
    await userEvent.click(screen.getByRole('button', { name: 'line 3' }))
    await userEvent.click(screen.getByRole('button', { name: 'submit' }))

    expect(screen.getByText('✓ 2 / 2 bad lines found')).toHaveClass('pass')
    expect(screen.queryByText(/missed|not a problem/)).toBeNull()
  })

  it.each(['/review/99', '/review/abc', '/review/41'])(
    'says so when %s does not exist',
    async (path) => {
      setup(path)
      expect(await screen.findByRole('heading', { name: 'review not found' })).toBeInTheDocument()
    },
  )

  it('offers a retry when the API fails', async () => {
    setup('/review/40', { failing: true })
    expect(await screen.findByText('✗ fail: could not reach the API')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'retry' })).toBeInTheDocument()
  })
})
