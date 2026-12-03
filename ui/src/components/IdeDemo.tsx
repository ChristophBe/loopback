import { useEffect, useState } from 'react'

import { CheckResult } from './CheckResult'
import { CodeBlock, type CodeLine } from './CodeBlock'
import { Prompt } from './Prompt'
import { XpBar } from './XpBar'

export type IdeScript = {
  /** Window title, for example `goland · redis-server`. */
  title: string
  meta: string
  lessonTitle: string
  objective: string
  file: string
  /** The file as it starts. The line at `editIndex` is the one the learner changes. */
  lines: string[]
  editIndex: number
  /** The first, wrong attempt and the fix that passes. */
  attempt: string
  fix: string
  command: string
  testName: string
  expected: string
  got: string
  next: string
  xp: number
  level: number
  xpBefore: number
  target: number
  streakBefore: number
  /** A bad-code review: one line is flagged, then improved. */
  review: { file: string; lines: string[]; flagIndex: number; note: string; fix: string }
  quiz: { question: string; answer: string; reply: string }
  card: { front: string; back: string }
}

type Scene = 'lesson' | 'review' | 'quiz' | 'cards'

const TABS: { scene: Scene; label: string }[] = [
  { scene: 'lesson', label: 'lesson · ide' },
  { scene: 'review', label: 'review · ide + phone' },
  { scene: 'quiz', label: 'quiz · phone' },
  { scene: 'cards', label: 'flashcards · phone' },
]

/** 0 read, 1 first edit, 2 first run (fails), 3 second edit, 4 second run (passes), 5 reward. */
const LAST = 5
const TYPE_MS = 32

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * A miniature of the plugin: lesson panel, editor, terminal and progress. It plays the loop
 * (read, change, run, read the trace, fix, run, earn xp) and starts again. Without JavaScript, or
 * with `prefers-reduced-motion`, it shows the finished loop and never moves.
 */
export function IdeDemo({ script }: { script: IdeScript }) {
  const [stage, setStage] = useState(LAST)
  const [typed, setTyped] = useState(Infinity)
  const [cmd, setCmd] = useState(Infinity)
  const [scene, setScene] = useState<Scene>('lesson')
  const [sub, setSub] = useState(99)
  const [reply, setReply] = useState(Infinity)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let live = true

    const type = async (text: string, set: (n: number) => void) => {
      for (let n = 1; n <= text.length && live; n++) {
        set(n)
        await sleep(TYPE_MS)
      }
    }

    const play = async () => {
      while (live) {
        setStage(0)
        setTyped(0)
        setCmd(0)
        await sleep(2200)
        setStage(1)
        await type(script.attempt, setTyped)
        await sleep(700)
        setStage(2)
        await type(script.command, setCmd)
        await sleep(3400)
        setStage(3)
        setCmd(0)
        await type(script.fix, setTyped)
        await sleep(700)
        setStage(4)
        await type(script.command, setCmd)
        await sleep(2200)
        setStage(5)
        await sleep(3600)

        setScene('review')
        setSub(0)
        setTyped(0)
        await sleep(2200)
        setSub(1)
        await sleep(3200)
        setSub(2)
        await type(script.review.fix, setTyped)
        await sleep(600)
        setSub(3)
        await sleep(2600)

        setScene('quiz')
        setSub(0)
        setReply(0)
        await sleep(2200)
        setSub(1)
        await type(script.quiz.answer, setReply)
        await sleep(600)
        setSub(2)
        await sleep(2600)

        setScene('cards')
        setSub(0)
        await sleep(3000)
        setSub(1)
        await sleep(3400)
        setScene('lesson')
      }
    }
    void play()
    return () => {
      live = false
    }
  }, [script])

  const edited =
    stage === 0 ? script.lines[script.editIndex] : stage < 3 ? script.attempt : script.fix
  const shownEdit =
    stage === 1 || stage === 3
      ? edited.slice(0, Math.min(typed, edited.length))
      : stage === 0
        ? edited
        : stage === 2
          ? script.attempt
          : script.fix
  const code: CodeLine[] = script.lines.map((l, i) => ({
    tokens: i === script.editIndex ? shownEdit : l,
  }))

  const running = stage === 2 || stage === 4
  const command = script.command.slice(0, Math.min(cmd, script.command.length))
  const rewarded = stage === LAST
  const passed = stage >= 4
  const failed = stage === 2 || stage === 3

  const tabs = (
    <ul className="lb-ide__tabs">
      {TABS.map((t) => (
        <li key={t.scene} aria-current={scene === t.scene ? 'true' : undefined}>
          {t.label}
        </li>
      ))}
    </ul>
  )

  return (
    <div className="lb-ide" role="group" aria-label="the plugin, playing one loop">
      <p className="lb-ide__bar">
        <span className="lb-prompt__glyph">&gt;_ </span>
        {script.title}
      </p>
      <div className="lb-ide__body">
        {scene === 'lesson' && (
          <>
            <aside className="lb-ide__lesson">
              <p className="lb-label">{script.meta}</p>
              <h3>{script.lessonTitle}</h3>
              <p>{script.objective}</p>
              <XpBar
                level={script.level}
                xp={rewarded ? script.xpBefore + script.xp : script.xpBefore}
                target={script.target}
                streak={rewarded ? script.streakBefore + 1 : script.streakBefore}
                dailyDone={rewarded}
              />
            </aside>
            <div className="lb-ide__main">
              <p className="lb-label">{script.file}</p>
              <CodeBlock label={script.file} lines={code} />
              <div className="lb-ide__term">
                <p className="lb-ide__cmd">
                  <span className="lb-prompt__glyph">$ </span>
                  {running || passed || failed ? command : ''}
                  {(stage === 1 || stage === 3 || stage === 0) && (
                    <span className="lb-cursor" aria-hidden="true" />
                  )}
                  {running && cmd < script.command.length && (
                    <span className="lb-cursor" aria-hidden="true" />
                  )}
                </p>
                {(stage === 2 && cmd >= script.command.length) || stage === 3 ? (
                  <CheckResult
                    checks={[
                      {
                        name: script.testName,
                        status: 'fail',
                        expected: script.expected,
                        got: script.got,
                      },
                    ]}
                    next={script.next}
                  />
                ) : null}
                {passed && (stage === 5 || cmd >= script.command.length) && (
                  <CheckResult
                    checks={[{ name: script.testName, status: 'pass', ms: 2 }]}
                    next={rewarded ? `+${script.xp} xp` : undefined}
                  />
                )}
              </div>
            </div>
          </>
        )}
        {scene === 'review' && (
          <div className="lb-ide__main lb-ide__main--full">
            <p className="lb-label">review · {script.review.file}</p>
            <CodeBlock
              label="bad code to review"
              lines={script.review.lines.map((l, i) =>
                i === script.review.flagIndex
                  ? {
                      tokens:
                        sub >= 2
                          ? script.review.fix.slice(0, Math.min(typed, script.review.fix.length))
                          : l,
                      flag: sub === 1 || sub === 2,
                      note: sub === 1 ? script.review.note : undefined,
                    }
                  : { tokens: l },
              )}
            />
            {sub >= 3 && (
              <CheckResult
                checks={[{ name: 'review: return the error', status: 'pass' }]}
                next="+20 xp"
              />
            )}
          </div>
        )}
        {scene === 'quiz' && (
          <div className="lb-ide__main lb-ide__main--full">
            <Prompt
              id="demo-quiz"
              label={script.quiz.question}
              value={script.quiz.answer.slice(0, Math.min(reply, script.quiz.answer.length))}
              placeholder="your answer"
              readOnly
            />
            {sub >= 2 && (
              <CheckResult checks={[{ name: script.quiz.reply, status: 'pass' }]} next="+10 xp" />
            )}
          </div>
        )}
        {scene === 'cards' && (
          <div className="lb-ide__main lb-ide__main--full">
            <p className="lb-label">flashcard · {sub === 0 ? 'front' : 'back'}</p>
            <p className="lb-card">{sub === 0 ? script.card.front : script.card.back}</p>
          </div>
        )}
      </div>
      {tabs}
    </div>
  )
}
