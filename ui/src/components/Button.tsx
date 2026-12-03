import type { ButtonHTMLAttributes } from 'react'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** One primary button per view: the action that moves the learner forward. */
  primary?: boolean
}

export function Button({ primary = false, className, type = 'button', ...rest }: Props) {
  const classes = ['lb-btn', primary && 'lb-btn--primary', className].filter(Boolean).join(' ')
  return <button type={type} className={classes} {...rest} />
}
