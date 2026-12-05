import { readdirSync, readFileSync } from 'node:fs'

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

  it('draw no shadows and gradients only for the dot grid, glows and fades', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(rules).not.toMatch(/box-shadow/)
    const linear = rules.split('\n').filter((line) => line.includes('linear-gradient'))
    expect(linear.filter((line) => !/mask-image/.test(line))).toEqual([])
    expect(rules).not.toMatch(/conic-gradient|repeating-/)
    const owners = [...rules.matchAll(/([^{}]+)\{[^{}]*radial-gradient/g)].map((m) => m[1].trim())
    expect(owners.filter((selector) => !/::before\s*$/.test(selector))).toEqual([])
  })

  it('sets the spacing of the marketing surfaces from variables, never from raw lengths', () => {
    const marketing = css.slice(css.indexOf('/* Marketing surfaces'))
    const raw = marketing
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => /^(padding|margin|gap|row-gap|column-gap)[a-z-]*:/.test(line))
      .filter((line) => /\d+(\.\d+)?(px|rem|em|ch|vh|vw)\b/.test(line))
    expect(raw).toEqual([])
    expect(marketing).toContain('--lb-band:')
  })

  it('moves the marketing surfaces only without a reduced-motion request', () => {
    const marketing = css
      .slice(css.indexOf('/* Marketing surfaces'))
      .replace(/\/\*[\s\S]*?\*\//g, '')
    const guard = marketing.indexOf('@media (prefers-reduced-motion: no-preference)')
    expect(guard).toBeGreaterThan(-1)
    expect(marketing.indexOf('animation')).toBeGreaterThan(guard)
    expect(marketing.indexOf('transition')).toBe(-1)
    expect(marketing).toContain('animation: lb-typing')
    expect(marketing).toContain('animation: lb-reveal')
  })

  it('keeps the marketing classes off the lesson, quiz and review screens', () => {
    const marketing = /\blb-(?:band|dotgrid|glow|display|typing|reveal|hue|sticky|steps)/
    // The overview pages (dashboard and course path) are not quiet screens: they may use bands,
    // hues, display sizes and step cards, but no dot grid, glow, typing, reveal or sticky header.
    // The account screens (sign-in, device, profile) get the same bands and the glow from
    // HeroFrame, the only page file besides the overview pages that may use them.
    const overview = /^(Dashboard|CoursePage|HeroFrame)(\.test)?\.tsx$|^(Auth|Profile)\.test\.tsx$/
    const overviewBans = /\blb-(?:dotgrid|typing|reveal|sticky)/
    for (const file of readdirSync('src/pages').filter((name) => /\.tsx$/.test(name))) {
      const source = readFileSync(`src/pages/${file}`, 'utf8')
      expect(source, file).not.toMatch(overview.test(file) ? overviewBans : marketing)
      if (/^(Dashboard|CoursePage)(\.test)?\.tsx$/.test(file))
        expect(source, file).not.toMatch(/\blb-glow/)
    }
  })
})
