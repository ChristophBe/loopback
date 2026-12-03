import type { Step } from '@loopback/ui'

export const repo = 'https://github.com/ChristophBe/loopback'

export const nav = [
  { href: '/#approach', label: 'approach' },
  { href: '/#try', label: 'try it' },
  { href: '/#content', label: 'content' },
  { href: '/#contribute', label: 'contribute' },
] as const

export const pillars: Step[] = [
  {
    name: 'learn by building',
    illustration: 'build',
    description:
      'You grow one real project over many lessons, such as a Redis-style server. Language features, best practices and design choices appear when the project needs them.',
    art: {
      title: 'redis-server · the path',
      lines: [
        'resp/parse.go     ✓ lesson 01',
        'store/store.go    ✓ lesson 02',
        'server/conn.go    ✓ lesson 03',
        'expire/ttl.go     → lesson 04',
      ],
    },
  },
  {
    name: 'in a real environment',
    illustration: 'environment',
    description:
      'Lessons run in your own IDE with your own toolchain and your own repository. You get used to the tools you use at work as well as the language.',
    art: {
      title: 'goland · your repository',
      lines: [
        'project    redis-server',
        'edit       resp/parse.go',
        'toolchain  your go install',
        'run        go test ./...  ✓',
      ],
    },
  },
  {
    name: 'short gamified loops',
    illustration: 'loop',
    description:
      'One loop is about 5 minutes and one small change. Checks give a trace, and xp, levels, a streak and a daily goal keep you coming back.',
    art: {
      title: 'one loop · 5 min',
      lines: [
        'read → change → run → trace',
        '[#######.......]  340 / 500 xp',
        'streak  7 days  ✓ daily goal',
      ],
    },
  },
]

export const footer = [
  {
    title: 'learn',
    links: [
      { label: 'approach', href: '/loopback/#approach' },
      { label: 'try the loop', href: '/loopback/#try' },
      { label: 'learning content', href: '/loopback/#content' },
    ],
  },
  {
    title: 'project',
    links: [
      { label: 'source on github', href: repo },
      { label: 'what the mvp contains', href: `${repo}/blob/main/mvp.md` },
      { label: 'goal', href: `${repo}/blob/main/goal.md` },
    ],
  },
  {
    title: 'contribute',
    links: [
      {
        label: 'good first issues',
        href: `${repo}/issues?q=is%3Aopen+label%3A%22good+first+issue%22`,
      },
      { label: 'content format', href: `${repo}/blob/main/docs/content-format.md` },
      { label: 'licence (MIT)', href: `${repo}/blob/main/LICENSE` },
    ],
  },
]
