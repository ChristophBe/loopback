import type { CodeLine } from '@loopback/ui'

export const exampleReview: CodeLine[] = [
  {
    tokens: [
      { k: 'k', t: 'func' },
      { t: ' ' },
      { k: 'f', t: 'handle' },
      { t: '(conn net.Conn) {' },
    ],
  },
  { tokens: [{ t: '    buf, err := conn.Read(data)' }] },
  {
    tokens: [{ t: '    ' }, { k: 'f', t: 'panic' }, { t: '(err)' }],
    flag: true,
    note: 'A closed connection is normal. Return the error and let the caller close.',
  },
  { tokens: [{ t: '}' }] },
]
