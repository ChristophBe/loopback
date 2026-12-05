import type { ReactNode } from 'react'

/**
 * The hero-style frame of the account screens (sign-in, device, profile): a band with a glow,
 * the label and the display title as its head and the content as its body. The lesson, quiz and
 * review screens never use it (brand/README.md, "Quiet screens").
 */
export function HeroFrame({
  label,
  title,
  children,
}: {
  label: string
  title: string
  children: ReactNode
}) {
  return (
    <main>
      <section className="lb-band lb-glow lb-hue--accent">
        <div className="lb-band__head">
          <span className="lb-band__rule" />
          <p className="lb-label">{label}</p>
          <h1 className="lb-display">{title}</h1>
        </div>
        <div className="lb-band__body">{children}</div>
      </section>
    </main>
  )
}
