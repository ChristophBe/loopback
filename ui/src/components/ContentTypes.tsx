import type { ReactNode } from 'react'

import { Illustration, type IllustrationName } from '../illustrations/Illustration'

/** A grid of learning content types. */
export function TypeGrid({ children }: { children: ReactNode }) {
  return <div className="lb-types">{children}</div>
}

type Props = {
  name: string
  /** Where the learner meets it, for example `in your ide` or `on your phone`. */
  where: string
  status: 'mvp' | 'later'
  /** The description, one or two sentences. */
  children: ReactNode
  /** A real example of the content, built from the other components. */
  preview?: ReactNode
  illustration?: IllustrationName
}

/** One kind of learning content with a short example. The status is printed as a word. */
export function ContentTypeCard({ name, where, status, children, preview, illustration }: Props) {
  return (
    <article className={status === 'mvp' ? 'lb-type' : 'lb-type lb-type--later'}>
      {illustration && <Illustration name={illustration} size="small" />}
      <p className="lb-label">
        {status === 'mvp' ? '✓ mvp' : '· later'} · {where}
      </p>
      <h3>{name}</h3>
      <p>{children}</p>
      {preview && <div className="lb-type__preview">{preview}</div>}
    </article>
  )
}
