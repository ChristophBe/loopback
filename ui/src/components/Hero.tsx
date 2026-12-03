import type { ReactNode } from 'react'

type Props = {
  label: string
  title: string
  children: ReactNode
  actions?: ReactNode
  /** Usually the typing terminal. */
  aside?: ReactNode
}

/** The first screen: headline, one sentence, the actions and a live example. */
export function Hero({ label, title, children, actions, aside }: Props) {
  return (
    <section className="lb-hero" aria-labelledby="hero-title">
      <div className="lb-hero__text">
        <p className="lb-label">{label}</p>
        <h1 id="hero-title" className="lb-hero__title">
          {title}
        </h1>
        <p className="lb-hero__lead">{children}</p>
        <div className="lb-hero__actions">{actions}</div>
      </div>
      {aside && <div className="lb-hero__aside">{aside}</div>}
    </section>
  )
}
