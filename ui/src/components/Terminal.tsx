import type { ReactNode } from 'react'

/** A prompt-styled block for commands and short output, with the blinking cursor. */
export function Terminal({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="lb-terminal" role="group" aria-label={label}>
      {children}
      <span className="lb-cursor" aria-hidden="true" />
    </div>
  )
}

export function TerminalLine({ prompt = '$', children }: { prompt?: string; children: ReactNode }) {
  return (
    <p className="lb-terminal__line">
      <span className="lb-prompt__glyph" aria-hidden="true">
        {prompt}{' '}
      </span>
      {children}
    </p>
  )
}
