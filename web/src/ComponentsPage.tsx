import { useState, type CSSProperties } from 'react'

import { CodeBlock } from './CodeBlock'
import { XpBar } from './XpBar'

const SAMPLE = [
  '// parse +OK\\r\\n',
  'fn parse(input: &str) -> Result<&str, Error> {',
  '    let end = 2; // "+"',
  '    Ok(&input[1..end])',
  '}',
].join('\n')

const HUES = ['accent', 'keyword', 'string', 'number'] as const

const STEPS = [
  ['read', 'Read the lesson.'],
  ['type', 'Write the code.'],
  ['check', 'Run the checks.'],
] as const

const TYPED = '$ loopback start redis-lite'

const LONG_LINE =
  'let reply = format!("+{}\\r\\n", store.get(&key).unwrap_or_default().trim().to_owned());'

/** Colors a few tokens of the sample with the `syn-*` classes. */
function highlight(text: string) {
  return text.split(/(\/\/.*|"[^"]*"|\bfn\b|\blet\b|\b\d+\b)/).map((part, i) => {
    if (part.startsWith('//'))
      return (
        <span key={i} className="syn-c">
          {part}
        </span>
      )
    if (part.startsWith('"'))
      return (
        <span key={i} className="syn-s">
          {part}
        </span>
      )
    if (part === 'fn' || part === 'let')
      return (
        <span key={i} className="syn-k">
          {part}
        </span>
      )
    if (/^\d+$/.test(part))
      return (
        <span key={i} className="syn-n">
          {part}
        </span>
      )
    return part
  })
}

function SelectableDemo() {
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set([3]))
  const toggle = (line: number) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (!next.delete(line)) next.add(line)
      return next
    })
  return (
    <CodeBlock
      label="selectable lines"
      code={SAMPLE}
      selectable
      selected={selected}
      onToggle={toggle}
      renderLine={highlight}
    />
  )
}

/**
 * Shows every `lb-` component of brand/README.md. Development only: mount it
 * at `/dev/components` behind `import.meta.env.DEV`.
 */
export function ComponentsPage() {
  return (
    <main className="page">
      <p className="lb-label">dev · components</p>
      <h1>components</h1>

      <section aria-labelledby="c-button">
        <h2 id="c-button">button</h2>
        <p style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--lb-space-2)' }}>
          <button type="button" className="lb-btn lb-btn--primary">
            run checks
          </button>
          <button type="button" className="lb-btn">
            show hint
          </button>
          <button type="button" className="lb-btn" disabled>
            start lesson
          </button>
        </p>
      </section>

      <section aria-labelledby="c-prompt">
        <h2 id="c-prompt">prompt</h2>
        <label className="lb-label" htmlFor="dev-answer">
          answer
        </label>
        <div className="lb-prompt">
          <span className="lb-prompt__glyph">$</span>
          <input
            id="dev-answer"
            className="lb-input"
            placeholder="type the function name"
            autoComplete="off"
          />
        </div>
        <p className="lb-field-error">✗ expected a function name, got an empty answer</p>
        <p>
          decorative field <span className="lb-cursor" aria-hidden="true" />
        </p>
      </section>

      <section aria-labelledby="c-card">
        <h2 id="c-card">card and streak chip</h2>
        <div className="lb-card">
          <p className="lb-label">streak</p>
          <span className="lb-chip lb-chip--streak">7-day streak</span>
        </div>
      </section>

      <section aria-labelledby="c-lesson">
        <h2 id="c-lesson">lesson card</h2>
        <div style={{ display: 'grid', gap: 'var(--lb-space-6)' }}>
          <article className="lb-lesson lb-lesson--current">
            <p className="lb-label">rust · redis-lite · lesson 04 · 5 min</p>
            <h3 className="lb-lesson__title">parse a simple string</h3>
            <p className="lb-lesson__body">
              Return an error when the input has no <code>+</code> prefix.
            </p>
            <div className="lb-lesson__foot">
              <span>50 xp</span>
              <button type="button" className="lb-btn lb-btn--primary">
                start lesson
              </button>
            </div>
          </article>
          <article className="lb-lesson">
            <p className="lb-label">rust · redis-lite · lesson 03 · 5 min</p>
            <h3 className="lb-lesson__title">read a line from the socket</h3>
            <div className="lb-lesson__foot">
              <span className="lb-lesson__xp--done">✓ 50 xp</span>
              <button type="button" className="lb-btn">
                redo
              </button>
            </div>
          </article>
        </div>
      </section>

      <section aria-labelledby="c-xp">
        <h2 id="c-xp">xp bar</h2>
        <XpBar level={3} xp={340} target={500} streak={7} goalDone={0} goalTarget={1} />
      </section>

      <section aria-labelledby="c-check">
        <h2 id="c-check">check result</h2>
        <div className="lb-check">
          <div className="lb-check__row lb-check__row--fail">
            ✗ fail TestParseSimpleString · 4 ms
            <div className="lb-check__detail">
              <span>expected:</span>
              <span>Ok(&quot;OK&quot;)</span>
              <span>got:</span>
              <span>Err(MissingPrefix)</span>
            </div>
          </div>
          <div className="lb-check__row lb-check__row--warn">
            ! hint check the first byte before you slice
          </div>
          <div className="lb-check__row">✓ pass TestParseEmpty · 1 ms</div>
        </div>
        <p>Fix TestParseSimpleString first, then run the checks again.</p>
      </section>

      <section aria-labelledby="c-code">
        <h2 id="c-code">code block</h2>
        <CodeBlock
          label="flagged review"
          code={SAMPLE}
          flagged={{ 3: 'the end index is hard-coded. Search for the line break instead.' }}
          renderLine={highlight}
        />
        <p className="lb-label">select lines</p>
        <SelectableDemo />
        <p className="lb-label">long line scrolls</p>
        <CodeBlock label="long line" code={LONG_LINE} />
      </section>

      <section aria-labelledby="c-marketing">
        <h2 id="c-marketing">marketing surfaces</h2>
        <p>
          Allowed in the web app outside the lesson, quiz and review screens. Each one uses tokens
          only and stops moving under reduced motion.
        </p>

        <p className="lb-label">sticky header</p>
        <div className="lb-sticky lb-sticky--static lb-sticky--scrolled">
          <span>loopback</span>
          <span className="lb-label">overview · lessons · review</span>
        </div>

        <p className="lb-label">display size</p>
        <p className="lb-display">learn by building</p>

        <p className="lb-label">typing animation</p>
        <code className="lb-typing" style={{ '--lb-chars': TYPED.length } as CSSProperties}>
          {TYPED}
        </code>

        <p className="lb-label">dot grid, glow, hue accents, section band and one-time reveal</p>
        {HUES.map((hue, i) => (
          <div
            key={hue}
            className={`lb-band lb-glow${i % 2 ? ' lb-glow--right' : ''} lb-hue--${hue}`}
          >
            <div className="lb-band__head">
              <span className="lb-band__rule" />
              <p className="lb-label">hue · {hue}</p>
              <h3 className="lb-reveal">a band in the {hue} hue</h3>
            </div>
            <div className="lb-band__body lb-reveal">
              <p>Bands sit on one seamless background and fade into each other.</p>
            </div>
          </div>
        ))}

        <p className="lb-label">numbered step cards</p>
        <ol className="lb-steps">
          {STEPS.map(([title, text], i) => (
            <li key={title} className={`lb-steps__item lb-hue--${HUES[i % HUES.length]}`}>
              <p className="lb-steps__no" aria-hidden="true">
                {i + 1}
              </p>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  )
}
