export type FooterColumn = { title: string; links: { label: string; href: string }[] }

export function SiteFooter({ columns, note }: { columns: readonly FooterColumn[]; note: string }) {
  return (
    <footer className="lb-site-footer">
      <div className="lb-footer__cols">
        {columns.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <p className="lb-label">{c.title}</p>
            <ul className="lb-footer__list">
              {c.links.map((l) => (
                <li key={l.href}>
                  <a className="lb-link" href={l.href}>
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <p className="lb-label">{note}</p>
    </footer>
  )
}
