import type { AnchorHTMLAttributes } from 'react'

export function Link({ className, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  // eslint-disable-next-line jsx-a11y/anchor-has-content -- content comes through children
  return <a className={['lb-link', className].filter(Boolean).join(' ')} {...rest} />
}
