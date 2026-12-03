import { Fragment, useId, type ReactNode } from 'react'

const NONE: ReadonlySet<number> = new Set()
const NO_NOTES: Readonly<Record<number, string>> = {}
const NO_MARKS: Readonly<Record<number, Mark>> = {}

/** The verdict on a line in a result view: `✓` for a right call, `✗` for a wrong or missed one. */
export type Mark = 'right' | 'wrong'

export type CodeBlockProps = {
  /** Source as plain text; React escapes it. Lines are split on `\n`. */
  code: string
  /** Notes by 1-based line number. A noted line is flagged and the note shows under it. */
  flagged?: Readonly<Record<number, string>>
  /** Lets the learner toggle lines. Needs `onToggle`. */
  selectable?: boolean
  /** Verdicts by 1-based line number; they replace the flag and selection glyphs. */
  marks?: Readonly<Record<number, Mark>>
  /** 1-based numbers of the selected lines. */
  selected?: ReadonlySet<number>
  onToggle?: (line: number) => void
  /** Wraps the tokens of one line in `syn-*` spans. Defaults to plain text. */
  renderLine?: (text: string) => ReactNode
  /** Accessible name of the code region. */
  label?: string
}

/** Shows code with a line-number gutter, flagged lines with notes and optional line selection. */
export function CodeBlock({
  code,
  flagged = NO_NOTES,
  selectable = false,
  selected = NONE,
  marks = NO_MARKS,
  onToggle,
  renderLine = (text) => text,
  label = 'code',
}: CodeBlockProps) {
  const base = useId()
  return (
    // focusable so a keyboard user can scroll long lines; selectable lines are buttons already
    <pre className="lb-code" role="region" tabIndex={selectable ? undefined : 0} aria-label={label}>
      <code>
        {code
          .replace(/\r?\n$/, '')
          .split(/\r?\n/)
          .map((text, i) => {
            const no = i + 1
            const note = flagged[no]
            const on = selected.has(no)
            const className = [
              'lb-code__line',
              note !== undefined && 'lb-code__line--flag',
              selectable && 'lb-code__line--selectable',
              on && 'lb-code__line--selected',
              marks[no] && `lb-code__line--${marks[no]}`,
            ]
              .filter(Boolean)
              .join(' ')
            const cells = (
              <>
                <span className="lb-code__no">{no}</span>
                <span className="lb-code__src" id={`${base}-${no}`}>
                  {renderLine(text)}
                </span>
              </>
            )
            return (
              <Fragment key={no}>
                {selectable ? (
                  <button
                    type="button"
                    className={className}
                    aria-label={`line ${no}`}
                    aria-describedby={`${base}-${no}`}
                    aria-pressed={on}
                    onClick={() => onToggle?.(no)}
                  >
                    {cells}
                  </button>
                ) : (
                  <span className={className}>{cells}</span>
                )}
                {note !== undefined && <span className="lb-code__note">{note}</span>}
              </Fragment>
            )
          })}
      </code>
    </pre>
  )
}
