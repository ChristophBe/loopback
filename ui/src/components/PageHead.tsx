import type { ReactNode } from 'react'

type Props = { label: string; title: string; children: ReactNode; actions?: ReactNode }

/** The top of an inner page: meta line, title, a one-sentence answer and an optional action. */
export function PageHead({ label, title, children, actions }: Props) {
  return (
    <header className="lb-pagehead">
      <p className="lb-label">{label}</p>
      <h1>{title}</h1>
      <p>{children}</p>
      {actions && <div className="lb-hero__actions">{actions}</div>}
    </header>
  )
}
