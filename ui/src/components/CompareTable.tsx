export type CompareRow = { feature: string; loopback: boolean; video: boolean; sandbox: boolean }

const mark = (yes: boolean) => (yes ? '✓ yes' : '· no')

/** Compares categories, never named products. Every cell is a word and a glyph. */
export function CompareTable({ rows }: { rows: readonly CompareRow[] }) {
  return (
    <div className="lb-scroll">
      <table className="lb-table lb-table--wide">
        <caption className="lb-label">loopback compared with other ways to learn</caption>
        <thead>
          <tr>
            <th scope="col">you get</th>
            <th scope="col">loopback</th>
            <th scope="col">video courses</th>
            <th scope="col">browser sandboxes</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.feature}>
              <th scope="row">{r.feature}</th>
              <td className="lb-compare__us">{mark(r.loopback)}</td>
              <td>{mark(r.video)}</td>
              <td>{mark(r.sandbox)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
