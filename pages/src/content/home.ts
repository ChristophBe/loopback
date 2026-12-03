import type { IdeScript, TypedLine, Way } from '@loopback/ui'

import { repo } from './site'

const base = `${repo}`

export const hero = {
  label: 'open source coding trainer',
  title: 'learn to code by building real projects',
  lead: 'Short gamified lessons in your own IDE, one small change at a time. We start with go and rust. More languages and frameworks come later.',
}

export const typed: TypedLine[] = [
  { text: 'go test ./...' },
  { prompt: ' ', text: '✗ fail TestParseSimpleString' },
  { prompt: ' ', text: 'expected: +OK\\r\\n' },
  { prompt: ' ', text: 'got:      ""' },
  { text: '# one line later' },
  { text: 'go test ./...' },
  { prompt: ' ', text: '✓ pass TestParseSimpleString · +50 xp' },
]

export const demo = {
  title: 'Parse a simple string reply',
  meta: 'go · redis server · lesson 04 · 5 min',
  file: 'resp/parse.go',
  lines: [
    'func parseSimpleString(in string) (string, error) {',
    '    if !strings.HasPrefix(in, "+") {',
    '        return "", errNoPrefix',
    '    }',
    '    return "", nil',
    '}',
  ],
  editIndex: 4,
  testName: 'TestParseSimpleString',
  expected: '"OK"',
  accepts: ['TrimPrefix\\(\\s*in\\s*,\\s*"\\+"\\s*\\)', 'in\\[1:\\]'],
  outcomes: [{ pattern: '^\\s*return\\s+in\\s*,', got: '"+OK"' }],
  got: '""',
  hints: [
    'The input still has its + prefix when it reaches the return line.',
    'The strings package has a function that removes a prefix.',
  ],
  solution: '    return strings.TrimPrefix(in, "+"), nil',
  next: 'Return the text after the + prefix, then run the checks again.',
  xp: 50,
}

export const ways: Way[] = [
  {
    name: 'write a lesson',
    illustration: 'write-lesson',
    description:
      'Lessons are Markdown with YAML metadata. Starter code, tests, hints and the explanation for each failure.',
    href: `${base}/blob/main/docs/content-format.md`,
    action: 'read the content format',
  },
  {
    name: 'pick an issue',
    illustration: 'pick-issue',
    description: 'Tickets follow a Definition of Ready, so you can finish them without asking.',
    href: `${base}/issues?q=is%3Aopen+label%3A%22good+first+issue%22`,
    action: 'see good first issues',
  },
  {
    name: 'build the trainer',
    illustration: 'build-trainer',
    description: 'Go backend, JetBrains plugin and React web app, generated from one set of specs.',
    href: `${base}/blob/main/architecture.md`,
    action: 'read the architecture',
  },
  {
    name: 'report a bug or an idea',
    illustration: 'report',
    description: 'Use the issue forms. In Claude Code, /issue and /bug write them for you.',
    href: `${base}/issues/new/choose`,
    action: 'open an issue',
  },
]

export const firstSteps = [
  { name: 'clone', description: 'git clone the repository and run make up.' },
  { name: 'pick', description: 'Choose an issue labeled good first issue.' },
  { name: 'change', description: 'Do it by hand, or run /implement <number> in Claude Code.' },
  { name: 'open a pull request', description: 'CI runs lint, tests and check-gen.' },
] as const

// Sample numbers for the hero: not real learner data.
export const ide: IdeScript = {
  title: 'goland · redis-server',
  meta: 'go · redis server · lesson 04 · 5 min',
  lessonTitle: 'Parse a simple string',
  objective: 'Return the text after the + prefix. Make TestParseSimpleString pass.',
  file: 'resp/parse.go',
  lines: [
    'func parseSimpleString(in string) (string, error) {',
    '    if !strings.HasPrefix(in, "+") {',
    '        return "", errNoPrefix',
    '    }',
    '    return "", nil',
    '}',
  ],
  editIndex: 4,
  attempt: '    return in, nil',
  fix: '    return strings.TrimPrefix(in, "+"), nil',
  command: 'go test ./...',
  testName: 'TestParseSimpleString',
  expected: '"OK"',
  got: '"+OK"',
  next: 'Trim the + prefix, then run the checks again.',
  xp: 50,
  level: 1,
  xpBefore: 150,
  target: 500,
  streakBefore: 3,
  review: {
    file: 'server/conn.go',
    lines: [
      'func handle(conn net.Conn) {',
      '    buf, err := read(conn)',
      '    panic(err)',
      '    reply(conn, buf)',
      '}',
    ],
    flagIndex: 2,
    note: 'A closed connection is normal. Return the error and let the caller close.',
    fix: '    if err != nil { return err }',
  },
  quiz: {
    question: 'what does the server reply to PING?',
    answer: '+PONG',
    reply: 'quiz: PING answers +PONG',
  },
  card: {
    front: 'Which prefix marks a RESP simple string?',
    back: '+ (a plus sign), then the text and \\r\\n.',
  },
}
