function Page({ label, title }: { label: string; title: string }) {
  return (
    <main className="page">
      <p className="label">{label}</p>
      <h1>{title}</h1>
    </main>
  )
}

export const NotFound = () => <Page label="404" title="not found" />
