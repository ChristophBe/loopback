import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const generated = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

describe.each([
  ['web', './gen/tokens.css'],
  ['ui', '../../ui/src/gen/tokens.css'],
])('generated tokens of %s', (_, path) => {
  const css = generated(path)

  it('has no undefined values', () => {
    expect(css).not.toContain('undefined')
  })

  it('resolves --lb-pass to the accent color in dark and light', () => {
    const accent = (block: string) => block.match(/--lb-accent: ([^;]+);/)?.[1]
    const pass = (block: string) => block.match(/--lb-pass: ([^;]+);/)?.[1]
    const dark = css.slice(0, css.indexOf('@media'))
    const light = css.slice(css.indexOf(":root[data-theme='light']"))
    for (const block of [dark, light]) {
      expect(accent(block)).toMatch(/^#/)
      expect(pass(block)).toBe(accent(block))
    }
    expect(accent(dark)).not.toBe(accent(light))
  })
})
