import type { HTMLAttributes } from 'react'

/** The meta line above a title, for example `lesson 04 · 5 min`. */
export function Label({ className, ...rest }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={['lb-label', className].filter(Boolean).join(' ')} {...rest} />
}
