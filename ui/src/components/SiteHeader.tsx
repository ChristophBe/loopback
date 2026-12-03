import { useEffect, useRef, useState } from 'react'

import { GithubStars } from './GithubStars'
import { ThemeToggle } from './ThemeToggle'

export type NavItem = { href: string; label: string }

type Props = { base: string; nav: readonly NavItem[]; repo?: string }

const anchor = (href: string) => href.slice(href.indexOf('#') + 1)

/**
 * A quiet bar: the name as a prompt, text links with the current section marked by `>`, and the
 * two actions. A hairline appears only after the page scrolls.
 */
export function SiteHeader({ base, nav, repo }: Props) {
  const ref = useRef<HTMLElement>(null)
  const [current, setCurrent] = useState<string | null>(null)
  const [scrolled, setScrolled] = useState(false)

  // Publish the real height, so anchored sections land below the header at any width.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const publish = () =>
      document.documentElement.style.setProperty('--lb-header-h', `${el.offsetHeight}px`)
    publish()
    const observer = new ResizeObserver(publish)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Mark the section that crosses the upper part of the viewport.
  useEffect(() => {
    const targets = nav
      .map((n) => document.getElementById(anchor(n.href)))
      .filter((el): el is HTMLElement => el !== null)
    if (targets.length === 0 || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id)
      },
      { rootMargin: '-30% 0px -60% 0px' },
    )
    targets.forEach((t) => observer.observe(t))
    return () => observer.disconnect()
  }, [nav])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      ref={ref}
      className={scrolled ? 'lb-site-header lb-site-header--scrolled' : 'lb-site-header'}
    >
      <a className="lb-site-name" href={`${base}/`}>
        <span className="lb-prompt__glyph" aria-hidden="true">
          &gt;{' '}
        </span>
        loopback
        <span className="lb-cursor" aria-hidden="true" />
      </a>
      <nav aria-label="main">
        {nav.map((n) => (
          <a
            key={n.href}
            className="lb-nav__link"
            href={`${base}${n.href}`}
            aria-current={current === anchor(n.href) ? 'location' : undefined}
          >
            {n.label}
          </a>
        ))}
      </nav>
      <div className="lb-site-header__actions">
        {repo && <GithubStars repo={repo} />}
        <ThemeToggle />
      </div>
    </header>
  )
}
