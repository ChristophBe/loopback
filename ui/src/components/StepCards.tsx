import { Illustration, type IllustrationName } from '../illustrations/Illustration'

export type StepArt = { title: string; lines: readonly string[] }
export type Step = {
  name: string
  description: string
  art?: StepArt
  illustration?: IllustrationName
}

const MARKS = /(✓|→|✗|!)/

/** Colors the status glyphs of a line of art. The art is decorative, so it is hidden from readers. */
function Art({ art }: { art: StepArt }) {
  return (
    <div className="lb-art" aria-hidden="true">
      <p className="lb-art__bar">
        <span className="lb-prompt__glyph">&gt;_ </span>
        {art.title}
      </p>
      <pre className="lb-art__body">
        {art.lines.map((line, i) => (
          <span key={i} className="lb-art__line">
            {line.split(MARKS).map((part, j) =>
              MARKS.test(part) ? (
                <span key={j} className={part === '✗' ? 'lb-fail' : 'lb-art__mark'}>
                  {part}
                </span>
              ) : (
                part
              ),
            )}
            {'\n'}
          </span>
        ))}
      </pre>
    </div>
  )
}

/** The loop as numbered cards. The number is information: the order matters. */
export function StepCards({ steps, large = false }: { steps: readonly Step[]; large?: boolean }) {
  return (
    <ol className={large ? 'lb-steps lb-steps--big' : 'lb-steps'}>
      {steps.map((s, i) => (
        <li key={s.name} className="lb-steps__item">
          <p className="lb-steps__no" aria-hidden="true">
            {String(i + 1).padStart(2, '0')}
          </p>
          <div className="lb-steps__text">
            {s.illustration && <Illustration name={s.illustration} size="card" />}
            <h3>{s.name}</h3>
            <p>{s.description}</p>
          </div>
          {s.art && <Art art={s.art} />}
        </li>
      ))}
    </ol>
  )
}
