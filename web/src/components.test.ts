import { readFileSync } from 'node:fs'

// tests run from web/
const readme = readFileSync('../brand/README.md', 'utf8')
const css = readFileSync('src/components.css', 'utf8')

function classesIn(text: string): string[] {
  return [...new Set(text.match(/\b(?:lb|syn)-[a-z]+(?:__[a-z]+)?(?:--[a-z]+)?/g) ?? [])]
}

describe('brand components', () => {
  it('define every lb- and syn- class named in brand/README.md', () => {
    const named = classesIn(readme).filter((name) => !name.startsWith('lb-btn-'))
    expect(named.length).toBeGreaterThan(20)
    const missing = named.filter((name) => !css.includes(`.${name}`))
    expect(missing).toEqual([])
  })

  it('use only brand tokens as colors, spacing and radii', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(rules).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(rules).not.toMatch(/var\(--(?!lb-)/)
  })

  it('draw no shadows and no gradients', () => {
    expect(css).not.toMatch(/box-shadow|gradient/)
  })
})
