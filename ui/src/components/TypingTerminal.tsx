import { useEffect, useState } from 'react'

import { Terminal, TerminalLine } from './Terminal'

export type TypedLine = { prompt?: string; text: string; typed?: boolean }

const TICK_MS = 28
const PAUSE_MS = 450

/**
 * Plays a scripted session once. Without JavaScript, or with `prefers-reduced-motion`, the
 * finished session is shown, so the text never depends on the animation.
 */
export function TypingTerminal({ label, lines }: { label: string; lines: TypedLine[] }) {
  const total = lines.reduce((n, l) => n + l.text.length + 1, 0)
  const [shown, setShown] = useState(total)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let n = 0
    let timer: number
    const step = () => {
      n += 1
      setShown(n)
      if (n < total) timer = window.setTimeout(step, TICK_MS)
    }
    timer = window.setTimeout(() => {
      setShown(0)
      timer = window.setTimeout(step, PAUSE_MS)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [total])

  const starts = lines.map((_, i) => lines.slice(0, i).reduce((n, l) => n + l.text.length + 1, 0))
  const rows = lines.map((line, i) => ({
    line,
    start: starts[i],
    visible: Math.max(0, Math.min(line.text.length, shown - starts[i])),
  }))

  return (
    <Terminal label={label}>
      {rows.map(({ line, visible, start: at }, i) =>
        shown < total && shown <= at && i > 0 ? null : (
          <TerminalLine key={i} prompt={line.prompt}>
            {line.text.slice(0, visible)}
          </TerminalLine>
        ),
      )}
    </Terminal>
  )
}
