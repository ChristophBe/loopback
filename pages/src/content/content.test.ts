import { nav } from './site'
import { firstSteps, ways } from './home'

describe('site content', () => {
  it('points every nav entry at a section of the one page', () => {
    for (const { href } of nav) expect(href).toMatch(/^\/#[a-z-]+$/)
  })

  it('has a link for every way to contribute', () => {
    for (const w of ways) expect(w.href).toMatch(/^https:\/\/github\.com\//)
    expect(firstSteps.length).toBeGreaterThan(0)
  })

  it('follows the voice: no exclamation marks in content', () => {
    expect(JSON.stringify([ways, firstSteps])).not.toContain('!')
  })
})
