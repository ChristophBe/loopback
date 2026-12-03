import { Illustration, type IllustrationName } from '../illustrations/Illustration'

export type Way = {
  name: string
  description: string
  href: string
  action: string
  illustration?: IllustrationName
}

export function ContributeCards({ ways }: { ways: readonly Way[] }) {
  return (
    <ul className="lb-ways">
      {ways.map((w) => (
        <li key={w.name} className="lb-ways__item">
          {w.illustration && <Illustration name={w.illustration} size="small" />}
          <h3>{w.name}</h3>
          <p>{w.description}</p>
          <a className="lb-link" href={w.href}>
            {w.action} →
          </a>
        </li>
      ))}
    </ul>
  )
}
