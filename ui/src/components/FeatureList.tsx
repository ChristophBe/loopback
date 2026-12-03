export type Feature = { name: string; description: string; status: 'mvp' | 'later' }

/** Features with an explicit status. The word is always printed, never color alone. */
export function FeatureList({ features }: { features: Feature[] }) {
  return (
    <ul className="lb-features">
      {features.map((f) => (
        <li key={f.name} className="lb-features__item">
          <p className="lb-label">{f.status === 'mvp' ? '✓ mvp' : '· later'}</p>
          <h3 className="lb-features__name">{f.name}</h3>
          <p>{f.description}</p>
        </li>
      ))}
    </ul>
  )
}
