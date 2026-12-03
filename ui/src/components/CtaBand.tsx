import type { ReactNode } from 'react'

import { Illustration, type IllustrationName } from '../illustrations/Illustration'

/** The closing call to action of a page. */
export function CtaBand({
  title,
  children,
  actions,
  illustration,
}: {
  title: string
  children: ReactNode
  actions?: ReactNode
  illustration?: IllustrationName
}) {
  return (
    <section className="lb-cta-band" aria-labelledby="cta-title">
      {illustration && <Illustration name={illustration} size="head" />}
      <h2 id="cta-title">{title}</h2>
      <p>{children}</p>
      <div className="lb-hero__actions">{actions}</div>
    </section>
  )
}
