import { readFileSync } from 'node:fs'

// jsdom does not lay out, so this reads the CSS the browser gets. The 375px check itself is manual.
const strip = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '')
const styles = strip(readFileSync('src/styles.css', 'utf8'))
const components = strip(readFileSync('src/components.css', 'utf8'))
const html = readFileSync('index.html', 'utf8')

const rule = (css: string, selector: string) =>
  css.match(new RegExp(`(?:^|\\})\\s*${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`))?.[1] ?? ''

describe('phone-width layout', () => {
  it('scales the viewport to the device', () => {
    expect(html).toContain('width=device-width, initial-scale=1.0')
  })

  it('sizes every box with its padding and border included', () => {
    expect(styles).toMatch(/\*,[\s\S]*?\*::after\s*\{[^}]*box-sizing:\s*border-box/)
  })

  it('gives a view a 16px gutter and a readable measure', () => {
    const page = rule(styles, '.page')
    expect(page).toContain('padding: var(--lb-space-4)')
    expect(page).toContain('max-width: 72ch')
    expect(readFileSync('src/gen/tokens.css', 'utf8')).toContain('--lb-space-4: 16px;')
  })

  it('scrolls wide code inside its block', () => {
    expect(rule(components, '.lb-code')).toContain('overflow-x: auto')
    expect(rule(components, '.lb-code__line')).toContain('min-width: max-content')
    expect(rule(components, '.lb-check__detail')).toContain('overflow-x: auto')
  })

  it('wraps long words instead of widening the page', () => {
    expect(rule(styles, 'body')).toContain('overflow-wrap: break-word')
    expect(rule(components, '.lb-input')).toContain('min-width: 0')
  })

  it('lets the shell header wrap and the body shrink at phone width', () => {
    expect(rule(components, '.lb-sticky')).toContain('flex-wrap: wrap')
    expect(rule(components, '.lb-shell__nav')).toContain('flex-wrap: wrap')
    expect(rule(components, '.lb-shell__body')).toContain('min-width: 0')
  })
})
