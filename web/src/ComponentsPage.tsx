const XP_SEGMENTS = 20

type XpBarProps = { level: number; xp: number; target: number; streak: number; done: boolean }

function XpBar({ level, xp, target, streak, done }: XpBarProps) {
  const on = Math.min(XP_SEGMENTS, Math.round((xp / target) * XP_SEGMENTS))
  return (
    <div className="lb-xp">
      <span className="lb-label">level {level}</span>
      <div className="lb-xp__track" aria-hidden="true">
        {Array.from({ length: XP_SEGMENTS }, (_, i) => (
          <span key={i} className={i < on ? 'lb-xp__seg lb-xp__seg--on' : 'lb-xp__seg'} />
        ))}
      </div>
      <div className="lb-xp__meta">
        <span>
          {xp} / {target} xp
        </span>
        <span>{streak}-day streak</span>
        <span>{done ? "✓ today's lesson done" : "today's lesson open"}</span>
      </div>
    </div>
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
        <XpBar level={3} xp={340} target={500} streak={7} done={false} />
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
        <pre className="lb-code">
          <code>
            <span className="lb-code__line">
              <span className="lb-code__no">1</span>
              <span className="lb-code__src">
                <span className="syn-c">{'// parse +OK\\r\\n'}</span>
              </span>
            </span>
            <span className="lb-code__line">
              <span className="lb-code__no">2</span>
              <span className="lb-code__src">
                <span className="syn-k">fn</span> <span className="syn-f">parse</span>(input: &amp;
                <span className="syn-f">str</span>) -&gt; <span className="syn-f">Result</span>
              </span>
            </span>
            <span className="lb-code__line lb-code__line--flag">
              <span className="lb-code__no">3</span>
              <span className="lb-code__src">
                {'    let end = '}
                <span className="syn-n">2</span>
                {'; '}
                <span className="syn-s">&quot;+&quot;</span>
              </span>
            </span>
            <span className="lb-code__note">
              the end index is hard-coded. Search for the line break instead.
            </span>
          </code>
        </pre>
      </section>
    </main>
  )
}
