import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { CodeBlock } from './CodeBlock'

const code = 'fn a() {\n    b()\n}'

describe('CodeBlock', () => {
  it('numbers every line in a gutter', () => {
    const { container } = render(<CodeBlock code={code} />)

    const numbers = [...container.querySelectorAll('.lb-code__no')].map((n) => n.textContent)
    expect(numbers).toEqual(['1', '2', '3'])
    expect(container.querySelectorAll('.lb-code__src')[1]).toHaveTextContent('b()')
  })

  it('shows code as text and never as markup', () => {
    const { container } = render(<CodeBlock code={'a < b && c > "<i>x</i>"'} />)

    expect(container.querySelector('i')).toBeNull()
    expect(container.querySelector('.lb-code__src')).toHaveTextContent('a < b && c > "<i>x</i>"')
  })

  it('flags a line and puts its note directly under it', () => {
    const { container } = render(<CodeBlock code={code} flagged={{ 2: 'call b() once' }} />)

    const flag = container.querySelector('.lb-code__line--flag')
    expect(container.querySelectorAll('.lb-code__line--flag')).toHaveLength(1)
    expect(flag).toHaveTextContent('2')
    expect(flag?.nextElementSibling).toHaveClass('lb-code__note')
    expect(flag?.nextElementSibling).toHaveTextContent('call b() once')
  })

  it('does not wrap code and lets the block scroll', () => {
    const { container } = render(<CodeBlock code={'x'.repeat(300)} />)

    expect(container.querySelector('.lb-code__src')).toHaveTextContent('x'.repeat(300))
    // components.css sets white-space: pre and overflow-x: auto; the block is focusable to scroll by keyboard
    expect(screen.getByLabelText('code')).toHaveAttribute('tabindex', '0')
  })

  it('renders lines through renderLine', () => {
    const { container } = render(
      <CodeBlock code="fn" renderLine={(t) => <span className="syn-k">{t}</span>} />,
    )

    expect(container.querySelector('.lb-code__src .syn-k')).toHaveTextContent('fn')
  })

  it('ignores a trailing newline and CRLF', () => {
    const { container } = render(<CodeBlock code={'a\r\nb\r\n'} />)

    expect(container.querySelectorAll('.lb-code__no')).toHaveLength(2)
    expect(container.querySelectorAll('.lb-code__src')[0].textContent).toBe('a')
  })

  it('has no buttons unless selectable', () => {
    render(<CodeBlock code={code} />)

    expect(screen.queryByRole('button')).toBeNull()
  })

  it('toggles a selectable line and reports its number', async () => {
    const onToggle = vi.fn()
    render(<CodeBlock code={code} selectable selected={new Set([2])} onToggle={onToggle} />)

    const lines = screen.getAllByRole('button')
    expect(lines).toHaveLength(3)
    expect(lines.map((l) => l.getAttribute('aria-label'))).toEqual(['line 1', 'line 2', 'line 3'])
    expect(screen.getByRole('button', { name: 'line 2' })).toHaveAccessibleDescription('b()')
    expect(lines[0]).toHaveAttribute('aria-pressed', 'false')
    expect(lines[1]).toHaveAttribute('aria-pressed', 'true')
    expect(lines[1]).toHaveClass('lb-code__line--selected')

    await userEvent.click(lines[2])
    expect(onToggle).toHaveBeenCalledWith(3)
  })

  it('marks lines with a verdict', () => {
    const { container } = render(<CodeBlock code={code} marks={{ 1: 'right', 3: 'wrong' }} />)

    const lines = container.querySelectorAll('.lb-code__line')
    expect(lines[0]).toHaveClass('lb-code__line--right')
    expect(lines[1].className).toBe('lb-code__line')
    expect(lines[2]).toHaveClass('lb-code__line--wrong')
  })
})
