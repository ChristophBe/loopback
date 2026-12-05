import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'

import { useAuth } from './auth'
import { ThemeToggle } from './ThemeToggle'

const links = [
  { to: '/', label: 'dashboard', end: true },
  { to: '/practice', label: 'practice', end: false },
  { to: '/profile', label: 'profile', end: false },
]

// The lesson, quiz and review screens stay plain (brand/README.md, "Quiet screens").
const quiet = /^\/(course|practice\/(quiz|flashcards)|review)\//

const repoUrl = 'https://github.com/ChristophBe/loopback'

/** The frame of every page: sticky header, background, footer and theme toggle. */
export function Shell() {
  const { status } = useAuth()
  const { pathname } = useLocation()
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <div className={quiet.test(pathname) ? 'lb-shell' : 'lb-shell lb-glow lb-hue--accent'}>
      <header className={scrolled ? 'lb-sticky lb-sticky--scrolled' : 'lb-sticky'}>
        <Link className="lb-site-name" to="/">
          <span className="lb-prompt__glyph" aria-hidden="true">
            &gt;
          </span>
          loopback
          <span className="lb-cursor" aria-hidden="true" />
        </Link>
        {status !== 'signedOut' && (
          <nav className="lb-shell__nav" aria-label="main">
            {links.map((l) => (
              <NavLink key={l.to} className="lb-nav__link" to={l.to} end={l.end}>
                {l.label}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="lb-shell__actions">
          <ThemeToggle />
        </div>
      </header>
      <div className="lb-shell__body">
        <Outlet />
      </div>
      <footer className="lb-shell__footer">
        <p className="lb-label">
          loopback, a daily coding trainer. <a href={repoUrl}>source on GitHub</a>
        </p>
      </footer>
    </div>
  )
}
