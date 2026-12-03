import { shapes, type IllustrationName } from './shapes'

export type { IllustrationName }
export type IllustrationSize = 'head' | 'card' | 'small'

/** Decorative line art. The meaning is always in the text next to it, so it is hidden from readers. */
export function Illustration({
  name,
  size = 'card',
}: {
  name: IllustrationName
  size?: IllustrationSize
}) {
  return (
    <svg
      className={`lb-illo lb-illo--${size}`}
      viewBox="0 0 96 96"
      aria-hidden="true"
      focusable="false"
    >
      {shapes[name]}
    </svg>
  )
}

export const illustrationNames = Object.keys(shapes) as IllustrationName[]
