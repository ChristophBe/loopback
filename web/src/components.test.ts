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
    const defined = new Set(classesIn(css.replace(/\/\*[\s\S]*?\*\//g, '')))
    const missing = named.filter((name) => !defined.has(name))
    expect(missing).toEqual([])
  })

  it('use no hex colors and only lb- custom properties', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(rules).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(rules).not.toMatch(/var\(--(?!lb-)/)
  })

  it('draw no shadows and no gradients', () => {
    expect(css).not.toMatch(/box-shadow|gradient/)
  })
})
