export type Check = {
  name: string
  status: 'pass' | 'fail' | 'hint'
  ms?: number
  expected?: string
  got?: string
}

const status = {
  pass: { glyph: '✓', word: 'pass' },
  fail: { glyph: '✗', word: 'fail' },
  hint: { glyph: '!', word: 'hint' },
} as const

const order = { fail: 0, hint: 1, pass: 2 } as const

/** Failing tests first, then hints, then passes; ends with one sentence on the next step. */
export function CheckResult({ checks, next }: { checks: Check[]; next?: string }) {
  const sorted = [...checks].sort((a, b) => order[a.status] - order[b.status])
  return (
    <div className="lb-check">
      <ul className="lb-check__list">
        {sorted.map((c) => (
          <li
            key={c.name}
            className={[
              'lb-check__row',
              c.status === 'fail' && 'lb-check__row--fail',
              c.status === 'hint' && 'lb-check__row--warn',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <span>
              {status[c.status].glyph} {status[c.status].word} {c.name}
              {c.ms !== undefined && <span className="lb-check__ms"> {c.ms} ms</span>}
            </span>
            {c.status === 'fail' && (c.expected !== undefined || c.got !== undefined) && (
              <pre className="lb-check__detail">
                {`expected: ${c.expected ?? ''}\ngot:      ${c.got ?? ''}`}
              </pre>
            )}
          </li>
        ))}
      </ul>
      {next && <p className="lb-check__next">{next}</p>}
    </div>
  )
}
