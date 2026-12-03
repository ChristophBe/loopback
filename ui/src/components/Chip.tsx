import type { ReactNode } from 'react'

/** A small tag. The text always says what it means (`go`, `later`), never color alone. */
export function Chip({ children, active = false }: { children: ReactNode; active?: boolean }) {
  return <span className={active ? 'lb-chip lb-chip--on' : 'lb-chip'}>{children}</span>
}
