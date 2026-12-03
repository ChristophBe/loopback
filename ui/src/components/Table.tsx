import type { ReactNode } from 'react'

type Props = { caption: string; head: string[]; rows: ReactNode[][] }

/** A plain data table. Cells state their value as text (`yes`, `later`), never color alone. */
export function Table({ caption, head, rows }: Props) {
  return (
    <table className="lb-table">
      <caption className="lb-label">{caption}</caption>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) =>
              j === 0 ? (
                <th key={j} scope="row">
                  {cell}
                </th>
              ) : (
                <td key={j}>{cell}</td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
