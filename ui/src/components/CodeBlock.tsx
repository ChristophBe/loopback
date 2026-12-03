import type { ReactNode } from 'react'

export type Token = { k?: 'k' | 's' | 'f' | 'n' | 'c'; t: string }
export type CodeLine = { tokens: Token[] | string; flag?: boolean; note?: ReactNode }

function render(tokens: Token[] | string) {
  if (typeof tokens === 'string') return tokens
  return tokens.map((tok, i) =>
    tok.k ? (
      <span key={i} className={`syn-${tok.k}`}>
        {tok.t}
      </span>
    ) : (
      tok.t
    ),
  )
}

/** Source with a gutter. A flagged line shows ✗ and a note row says what is wrong. */
export function CodeBlock({ lines, label }: { lines: CodeLine[]; label: string }) {
  return (
    // A scrollable region must be reachable by keyboard.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="lb-code" role="group" aria-label={label} tabIndex={0}>
      {lines.map((line, i) => (
        <div key={i}>
          <div className={line.flag ? 'lb-code__line lb-code__line--flag' : 'lb-code__line'}>
            <span className="lb-code__no" aria-hidden="true">
              {line.flag ? '✗ ' : ''}
              {i + 1}
            </span>
            <code className="lb-code__src">{render(line.tokens)}</code>
          </div>
          {line.note && <div className="lb-code__note">{line.note}</div>}
        </div>
      ))}
    </div>
  )
}
