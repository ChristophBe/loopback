// @vitest-environment node
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('./styles/marketing.css', import.meta.url), 'utf8')

describe('marketing spacing system', () => {
  it('defines the spacing variables', () => {
    for (const name of ['band', 'head-gap', 'stack', 'card-pad', 'card-gap', 'inner']) {
      expect(css, name).toContain(`--lb-${name}:`)
    }
  })

  it('sets padding, margin and gap only from variables, never from raw lengths', () => {
    const raw = css
      .split('\n')
      .map((line, i) => ({ line: line.trim(), n: i + 1 }))
      .filter(({ line }) => /^(padding|margin|gap|row-gap|column-gap)[a-z-]*:/.test(line))
      .filter(({ line }) => /\d+(\.\d+)?(px|rem|em|ch|vh|vw)\b/.test(line))
    expect(raw).toEqual([])
  })
})

describe('scroll-linked fades', () => {
  it('use scroll-driven animations, only without a reduced-motion request, with no script', () => {
    const block = css.slice(css.indexOf('@supports (animation-timeline: view())'))
    expect(block).toContain('@media (prefers-reduced-motion: no-preference)')
    expect(block).toContain('animation-timeline: view()')
    expect(block).toContain('@keyframes lb-fade-in')
    expect(block).toContain('@keyframes lb-fade-out')
    expect(block).toMatch(/\.lb-section,\s*\.lb-cta-band \{\s*animation:/)
  })
})
