const SEGMENTS = 20

type Props = {
  level: number
  xp: number
  /** XP needed for the next level. */
  target: number
  streak: number
  dailyDone: boolean
}

export function XpBar({ level, xp, target, streak, dailyDone }: Props) {
  const on = Math.max(0, Math.min(SEGMENTS, Math.round((xp / target) * SEGMENTS)))
  return (
    <div className="lb-xp">
      <p className="lb-xp__text">
        level {level} · {xp} / {target} xp
      </p>
      <div className="lb-xp__track" aria-hidden="true">
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span key={i} className={i < on ? 'lb-xp__seg lb-xp__seg--on' : 'lb-xp__seg'} />
        ))}
      </div>
      <p className="lb-xp__meta">
        {streak}-day streak · daily goal {dailyDone ? '✓ done' : 'open'}
      </p>
    </div>
  )
}
