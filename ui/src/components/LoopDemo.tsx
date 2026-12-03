import { useState } from 'react'

import { Button } from './Button'
import { CheckResult, type Check } from './CheckResult'
import { XpBar } from './XpBar'

export type LoopDemoProps = {
  title: string
  meta: string
  file: string
  /** The file, line by line. The line at `editIndex` is an input the learner edits. */
  lines: string[]
  editIndex: number
  testName: string
  expected: string
  /** Patterns (regular expressions) of an edit that passes. */
  accepts: string[]
  /** What a wrong edit returns: the first matching pattern wins, else `got`. */
  outcomes: { pattern: string; got: string }[]
  got: string
  hints: string[]
  solution: string
  next: string
  xp: number
}

type Result = { status: 'fail'; got: string } | { status: 'pass' } | null

/**
 * One real lesson in the page: edit the highlighted line, run the checks, read the trace, ask for a
 * hint, and earn xp. The check is a pattern match, not a compiler.
 */
export function LoopDemo(props: LoopDemoProps) {
  const { lines, editIndex, accepts, outcomes, hints, solution } = props
  const initial = lines[editIndex]
  const [value, setValue] = useState(initial)
  const [result, setResult] = useState<Result>(null)
  const [hintCount, setHintCount] = useState(0)

  const run = () => {
    if (accepts.some((p) => new RegExp(p).test(value))) {
      setResult({ status: 'pass' })
      return
    }
    const hit = outcomes.find((o) => new RegExp(o.pattern).test(value))
    setResult({ status: 'fail', got: hit ? hit.got : props.got })
  }
  const reset = () => {
    setValue(initial)
    setResult(null)
    setHintCount(0)
  }

  const checks: Check[] =
    result?.status === 'fail'
      ? [{ name: props.testName, status: 'fail', expected: props.expected, got: result.got }]
      : result?.status === 'pass'
        ? [{ name: props.testName, status: 'pass', ms: 2 }]
        : []
  const passed = result?.status === 'pass'

  return (
    <div className="lb-demo">
      <p className="lb-label">{props.meta}</p>
      <h3 className="lb-demo__title">{props.title}</h3>
      <p className="lb-label">
        {props.file} · edit line {editIndex + 1}, then run the checks
      </p>
      <div className="lb-code lb-demo__code">
        {lines.map((line, i) => (
          <div key={i} className="lb-code__line">
            <span className="lb-code__no" aria-hidden="true">
              {i + 1}
            </span>
            {i === editIndex ? (
              <input
                className="lb-demo__edit"
                aria-label={`line ${i + 1} of ${props.file}`}
                value={value}
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => {
                  setValue(e.target.value)
                  setResult(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') run()
                }}
              />
            ) : (
              <code className="lb-code__src">{line}</code>
            )}
          </div>
        ))}
      </div>
      <div className="lb-demo__actions">
        <Button primary onClick={run}>
          run checks
        </Button>
        <Button
          disabled={hintCount >= hints.length || passed}
          onClick={() => setHintCount((n) => n + 1)}
        >
          hint {Math.min(hintCount + 1, hints.length)}/{hints.length}
        </Button>
        <Button
          onClick={() => {
            setValue(solution)
            setResult(null)
          }}
        >
          show solution
        </Button>
        <Button onClick={reset}>reset</Button>
      </div>
      {hintCount > 0 && (
        <p className="lb-demo__hint">
          ! hint {hintCount}: {hints[hintCount - 1]}
        </p>
      )}
      <div className="lb-demo__result" aria-live="polite">
        {checks.length === 0 && (
          <p className="lb-demo__idle">
            <span className="lb-prompt__glyph">$ </span>edit the line, then run the checks
          </p>
        )}
        {checks.length > 0 && (
          <CheckResult checks={checks} next={passed ? `+${props.xp} xp` : props.next} />
        )}
        {passed && <XpBar level={1} xp={150 + props.xp} target={500} streak={4} dailyDone />}
      </div>
    </div>
  )
}
