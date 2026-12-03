import type { AnchorHTMLAttributes } from 'react'

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { primary?: boolean }

/** A link that looks like a button, for navigation actions such as `view on github`. */
export function LinkButton({ primary = false, className, ...rest }: Props) {
  const classes = ['lb-btn', primary && 'lb-btn--primary', className].filter(Boolean).join(' ')
  // eslint-disable-next-line jsx-a11y/anchor-has-content -- content comes through children
  return <a className={classes} {...rest} />
}
