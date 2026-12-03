import type { InputHTMLAttributes } from 'react'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  id: string
  label: string
  /** `$` for answers, `>` for search. */
  glyph?: '$' | '>'
  /** Shown below the field, prefixed with ✗. */
  error?: string
}

export function Prompt({ id, label, glyph = '$', error, ...rest }: Props) {
  const errorId = `${id}-error`
  return (
    <div>
      <label className="lb-label" htmlFor={id}>
        {label}
      </label>
      <div className="lb-prompt">
        <span className="lb-prompt__glyph" aria-hidden="true">
          {glyph}
        </span>
        <input
          id={id}
          className="lb-input"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          {...rest}
        />
      </div>
      {error && (
        <p id={errorId} className="lb-fail">
          ✗ {error}
        </p>
      )}
    </div>
  )
}
