import { useState, useSyncExternalStore } from 'react'

type Theme = 'dark' | 'light'

const query = '(prefers-color-scheme: light)'

function subscribe(onChange: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/** Sun and moon in the brand's line style: 2px strokes, square caps. Decorative. */
function Sun() {
  return (
    <svg className="lb-switch__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="9" y="9" width="6" height="6" />
      <path d="M12 2 V5 M12 19 V22 M2 12 H5 M19 12 H22 M5 5 L7 7 M17 17 L19 19 M19 5 L17 7 M7 17 L5 19" />
    </svg>
  )
}

function Moon() {
  return (
    <svg className="lb-switch__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M20 14 A8 8 0 1 1 10 4 A6 6 0 0 0 20 14 Z" />
    </svg>
  )
}

/**
 * A switch between the dark and the light theme. Starts from the system setting and sets
 * `data-theme` on the root once the learner picks one. Moon on the left (dark), sun on the right.
 */
export function ThemeToggle() {
  const system = useSyncExternalStore<Theme>(
    subscribe,
    () => (window.matchMedia(query).matches ? 'light' : 'dark'),
    () => 'dark',
  )
  const [chosen, setChosen] = useState<Theme | null>(null)
  const light = (chosen ?? system) === 'light'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={light}
      aria-label="light theme"
      className="lb-switch"
      onClick={() => {
        const next: Theme = light ? 'dark' : 'light'
        document.documentElement.dataset.theme = next
        setChosen(next)
      }}
    >
      <Moon />
      <Sun />
      <span className="lb-switch__thumb" aria-hidden="true" />
    </button>
  )
}
