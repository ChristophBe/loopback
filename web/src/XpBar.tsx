const XP_SEGMENTS = 20

type XpBarProps = {
  level: number
  xp: number
  target: number
  streak: number
  goalDone: number
  goalTarget: number
}

/** The XpBar of brand/README.md: a 20-segment track with the numbers in text. */
export function XpBar({ level, xp, target, streak, goalDone, goalTarget }: XpBarProps) {
  const on = target > 0 ? Math.min(XP_SEGMENTS, Math.round((xp / target) * XP_SEGMENTS)) : 0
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
        <span>
          {goalTarget > 0 && goalDone >= goalTarget ? '✓ ' : ''}daily goal {goalDone} / {goalTarget}
        </span>
      </div>
    </div>
  )
}
