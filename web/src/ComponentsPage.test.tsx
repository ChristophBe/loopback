import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { ComponentsPage } from './ComponentsPage'

describe('ComponentsPage', () => {
  it('shows every component', () => {
    const { container } = render(<ComponentsPage />)

    for (const name of [
      'button',
      'prompt',
      'card and streak chip',
      'lesson card',
      'xp bar',
      'check result',
      'code block',
      'marketing surfaces',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    }
    expect(container.querySelector('.lb-btn--primary')).not.toBeNull()
    expect(container.querySelector('.lb-lesson--current')).not.toBeNull()
    expect(container.querySelector('.lb-check__row--fail .lb-check__detail')).not.toBeNull()
    expect(container.querySelector('.lb-code__line--flag + .lb-code__note')).not.toBeNull()
  })

  it('shows each allowed marketing surface', () => {
    const { container } = render(<ComponentsPage />)

    for (const selector of [
      '.lb-sticky',
      '.lb-display',
      '.lb-typing',
      '.lb-band.lb-glow',
      '.lb-glow--right',
      '.lb-hue--keyword',
      '.lb-hue--string',
      '.lb-hue--number',
      '.lb-band__head .lb-band__rule',
      '.lb-reveal',
      '.lb-steps .lb-steps__item .lb-steps__no',
    ]) {
      expect(container.querySelector(selector), selector).not.toBeNull()
    }
    expect(container.querySelectorAll('.lb-steps__item')).toHaveLength(3)
    const typing = container.querySelector('.lb-typing') as HTMLElement
    expect(typing.style.getPropertyValue('--lb-chars')).toBe(String(typing.textContent?.length))
  })

  it('fills the xp segments by the share of xp earned', () => {
    const { container } = render(<ComponentsPage />)

    expect(container.querySelectorAll('.lb-xp__seg')).toHaveLength(20)
    expect(container.querySelectorAll('.lb-xp__seg--on')).toHaveLength(14) // 340 / 500
    expect(screen.getByText('340 / 500 xp')).toBeInTheDocument()
  })

  it('labels the answer field and states status in words', () => {
    render(<ComponentsPage />)

    expect(screen.getByLabelText('answer')).toBeInTheDocument()
    expect(screen.getByText(/✗ fail TestParseSimpleString/)).toBeInTheDocument()
    expect(screen.getByText(/! hint/)).toBeInTheDocument()
  })

  it('toggles lines in the selectable code block demo', async () => {
    render(<ComponentsPage />)
    const demo = screen.getByLabelText('selectable lines')
    const first = demo.querySelector('button') as HTMLElement

    expect(first).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(first)
    expect(first).toHaveAttribute('aria-pressed', 'true')
  })
})
