export type Stat = { value: string; label: string }

export function StatStrip({ stats }: { stats: readonly Stat[] }) {
  return (
    <dl className="lb-stats">
      {stats.map((s) => (
        <div key={s.label} className="lb-stats__item">
          <dt className="lb-label">{s.label}</dt>
          <dd className="lb-stats__value">{s.value}</dd>
        </div>
      ))}
    </dl>
  )
}
