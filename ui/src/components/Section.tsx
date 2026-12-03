import type { ReactNode } from 'react'

type Props = {
  label?: string
  title: string
  id: string
  level?: 2 | 3
  /** One column: the head sits above the content and the content uses the whole width. */
  wide?: boolean
  children: ReactNode
}

/**
 * A titled band. `id` is the anchor of the whole band, so a link scrolls to its top. On a wide screen the head (accent rule, `label` meta line, title) sits in a left
 * column and the content in a right column. On a phone they stack.
 */
export function Section({ label, title, id, level = 2, wide = false, children }: Props) {
  const Heading = `h${level}` as const
  return (
    <section
      id={id}
      className={wide ? 'lb-section lb-section--wide' : 'lb-section'}
      aria-labelledby={`${id}-title`}
    >
      <div className="lb-section__head">
        <span className="lb-section__rule" aria-hidden="true" />
        {label && <p className="lb-label">{label}</p>}
        <Heading id={`${id}-title`} className="lb-section__title">
          {title}
        </Heading>
      </div>
      <div className="lb-section__body">{children}</div>
    </section>
  )
}
