import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  Button,
  CompareTable,
  ContributeCards,
  ContentTypeCard,
  CtaBand,
  TypeGrid,
  GithubStars,
  IdeDemo,
  Hero,
  Illustration,
  illustrationNames,
  LoopDemo,
  PageHead,
  ProjectList,
  ProjectCard,
  SiteFooter,
  SiteHeader,
  StatStrip,
  StepCards,
  TypingTerminal,
  CheckResult,
  CodeBlock,
  FeatureList,
  LessonCard,
  LinkButton,
  Prompt,
  Section,
  Table,
  Terminal,
  TerminalLine,
  ThemeToggle,
  XpBar,
} from './index'

describe('Button', () => {
  it('marks the primary action and can be disabled', () => {
    render(
      <>
        <Button primary>run checks</Button>
        <Button disabled>start lesson</Button>
      </>,
    )
    expect(screen.getByRole('button', { name: 'run checks' })).toHaveClass('lb-btn--primary')
    expect(screen.getByRole('button', { name: 'start lesson' })).toBeDisabled()
  })
})

describe('Prompt', () => {
  it('labels the input and shows the error with the glyph', () => {
    render(<Prompt id="answer" label="answer" error="expected +OK" />)
    const input = screen.getByLabelText('answer')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('✗ expected +OK')
  })
})

describe('LessonCard', () => {
  it('pads the lesson number and highlights the current lesson', () => {
    render(
      <LessonCard
        language="go"
        project="redis"
        number={4}
        minutes={5}
        title="parse a ping"
        xp={50}
        current
      />,
    )
    expect(screen.getByText('go · redis · lesson 04 · 5 min')).toBeInTheDocument()
    expect(screen.getByRole('article')).toHaveClass('lb-lesson--current')
  })

  it('drops the body of a finished lesson', () => {
    render(
      <LessonCard
        language="go"
        project="redis"
        number={1}
        minutes={5}
        title="t"
        body="body"
        xp={50}
        done
      />,
    )
    expect(screen.queryByText('body')).not.toBeInTheDocument()
    expect(screen.getByText(/✓/)).toBeInTheDocument()
  })
})

describe('CheckResult', () => {
  it('lists failures first and prints glyph and word for every status', () => {
    render(
      <CheckResult
        checks={[
          { name: 'TestPing', status: 'pass', ms: 3 },
          { name: 'TestParseSimpleString', status: 'fail', expected: '+OK\\r\\n', got: '' },
          { name: 'TestStyle', status: 'hint' },
        ]}
        next="Return the +OK reply."
      />,
    )
    const rows = screen.getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('✗ fail TestParseSimpleString')
    expect(rows[1]).toHaveTextContent('! hint TestStyle')
    expect(rows[2]).toHaveTextContent('✓ pass TestPing')
    expect(rows[0]).toHaveTextContent('expected: +OK')
    expect(screen.getByText('Return the +OK reply.')).toBeInTheDocument()
  })
})

describe('XpBar', () => {
  it('fills round(xp / target * 20) segments and states the numbers', () => {
    const { container } = render(<XpBar level={2} xp={340} target={500} streak={7} dailyDone />)
    expect(container.querySelectorAll('.lb-xp__seg--on')).toHaveLength(14)
    expect(screen.getByText('level 2 · 340 / 500 xp')).toBeInTheDocument()
    expect(screen.getByText('7-day streak · daily goal ✓ done')).toBeInTheDocument()
  })
})

describe('CodeBlock', () => {
  it('numbers lines and shows the note under a flagged line', () => {
    const { container } = render(
      <CodeBlock
        label="bad code"
        lines={[
          { tokens: [{ k: 'k', t: 'func' }, { t: ' main() {}' }] },
          { tokens: 'panic(err)', flag: true, note: 'Return the error.' },
        ]}
      />,
    )
    expect(container.querySelector('.syn-k')).toHaveTextContent('func')
    expect(container.querySelector('.lb-code__line--flag')).toHaveTextContent('✗ 2panic(err)')
    expect(screen.getByText('Return the error.')).toBeInTheDocument()
  })
})

describe('Terminal', () => {
  it('renders lines with a decorative cursor', () => {
    const { container } = render(
      <Terminal label="demo">
        <TerminalLine>go test ./...</TerminalLine>
      </Terminal>,
    )
    expect(screen.getByRole('group', { name: 'demo' })).toHaveTextContent('go test ./...')
    expect(container.querySelector('.lb-cursor')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('Section and FeatureList', () => {
  it('names the section by its heading and prints the status word', () => {
    render(
      <Section id="f" label="features" title="what you get">
        <FeatureList features={[{ name: 'streak', description: 'daily', status: 'later' }]} />
      </Section>,
    )
    const region = screen.getByRole('region', { name: 'what you get' })
    expect(region).toBeInTheDocument()
    expect(region.querySelector('.lb-section__head')).toHaveTextContent(/^features\s*what you get$/)
    expect(region.querySelector('.lb-section__body')).toContainElement(screen.getByText('· later'))
    expect(screen.getByText('· later')).toBeInTheDocument()
  })
})

describe('ThemeToggle', () => {
  it('is a switch that sets data-theme on the root', async () => {
    window.matchMedia = () =>
      ({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList
    render(<ThemeToggle />)
    const toggle = screen.getByRole('switch', { name: 'light theme' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(document.documentElement.dataset.theme).toBe('light')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})

describe('LinkButton and Table', () => {
  it('renders a link styled as the primary button', () => {
    render(
      <LinkButton primary href="https://example.com">
        view on github
      </LinkButton>,
    )
    expect(screen.getByRole('link', { name: 'view on github' })).toHaveClass('lb-btn--primary')
  })

  it('renders headers with scope and a caption', () => {
    render(<Table caption="projects" head={['project', 'go']} rows={[['Shell', 'yes']]} />)
    expect(screen.getByRole('table', { name: 'projects' })).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'Shell' })).toBeInTheDocument()
  })
})

describe('StepCards art', () => {
  it('shows decorative art without exposing it to readers', () => {
    const { container } = render(
      <StepCards
        steps={[{ name: 'read', description: 'open it', art: { title: 'demo', lines: ['a ✓ b'] } }]}
      />,
    )
    expect(container.querySelector('.lb-art')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('.lb-art__mark')).toHaveTextContent('✓')
  })
})

describe('anchors', () => {
  it('puts the id on the band and names the region by its heading', () => {
    const { container } = render(
      <Section id="try" title="try it">
        <p>x</p>
      </Section>,
    )
    expect(container.querySelector('section#try')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'try it' })).toBeInTheDocument()
  })

  it('publishes the header height as a css variable', () => {
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
      unobserve() {}
    }
    window.matchMedia = () =>
      ({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList
    render(<SiteHeader base="/loopback" nav={[]} />)
    expect(document.documentElement.style.getPropertyValue('--lb-header-h')).toMatch(/px$/)
  })
})

describe('marketing components', () => {
  it('LoopDemo lets you edit the line, shows a trace for a wrong edit and passes the right one', async () => {
    const user = userEvent.setup()
    render(
      <LoopDemo
        title="Reply +OK"
        meta="go · redis server · lesson 04 · 5 min"
        file="resp/parse.go"
        lines={['func f() {', '    return "", nil', '}']}
        editIndex={1}
        testName="TestParseSimpleString"
        expected={'"OK"'}
        accepts={['TrimPrefix']}
        outcomes={[{ pattern: 'return in', got: '"+OK"' }]}
        got={'""'}
        hints={['look at strings', 'use TrimPrefix']}
        solution="    return strings.TrimPrefix(in, "
        next="Write the reply."
        xp={50}
      />,
    )
    const line = screen.getByRole('textbox', { name: 'line 2 of resp/parse.go' })

    await user.click(screen.getByRole('button', { name: 'run checks' }))
    expect(screen.getByText(/✗ fail TestParseSimpleString/)).toBeInTheDocument()
    expect(screen.getByText(/got:\s+""/)).toBeInTheDocument()

    await user.clear(line)
    await user.type(line, 'return in, nil')
    expect(screen.queryByText(/✗ fail/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'run checks' }))
    expect(screen.getByText(/got:\s+"\+OK"/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'hint 1/2' }))
    expect(screen.getByText(/! hint 1: look at strings/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'show solution' }))
    await user.click(screen.getByRole('button', { name: 'run checks' }))
    expect(screen.getByText(/✓ pass TestParseSimpleString/)).toBeInTheDocument()
    expect(screen.getByText('+50 xp')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'reset' }))
    expect(screen.queryByText(/✓ pass/)).not.toBeInTheDocument()
    expect(line).toHaveValue('    return "", nil')
  })

  it('TypingTerminal shows the finished session with reduced motion', () => {
    window.matchMedia = () =>
      ({
        matches: true,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList
    render(
      <TypingTerminal
        label="demo"
        lines={[{ text: 'go test ./...' }, { prompt: ' ', text: '✓ pass TestPing' }]}
      />,
    )
    expect(screen.getByRole('group', { name: 'demo' })).toHaveTextContent('✓ pass TestPing')
  })

  it('GithubStars falls back to a plain link when the API fails', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
    render(<GithubStars repo="https://github.com/ChristophBe/loopback" primary />)
    expect(await screen.findByRole('link', { name: 'star on github' })).toHaveAttribute(
      'href',
      'https://github.com/ChristophBe/loopback',
    )
    vi.unstubAllGlobals()
  })

  it('GithubStars shows the count when the API answers', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ stargazers_count: 42 }) }),
    )
    render(<GithubStars repo="https://github.com/ChristophBe/loopback" />)
    expect(await screen.findByRole('link', { name: 'star on github · 42' })).toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('CompareTable states every cell as a word', () => {
    render(
      <CompareTable
        rows={[{ feature: 'your own ide', loopback: true, video: false, sandbox: false }]}
      />,
    )
    expect(screen.getAllByText('· no')).toHaveLength(2)
    expect(screen.getByText('✓ yes')).toBeInTheDocument()
  })

  it('StepCards numbers the steps and ProjectCard states its status', () => {
    render(
      <>
        <StepCards steps={[{ name: 'read', description: 'open it' }]} />
        <ProjectCard name="Shell" builds="a shell" languages={['go', 'rust']} first={false} />
      </>,
    )
    expect(screen.getByText('01')).toBeInTheDocument()
    expect(screen.getByText('· later')).toBeInTheDocument()
    expect(screen.getByText('go')).toBeInTheDocument()
  })

  it('Hero, StatStrip, ContributeCards, CtaBand and the site chrome render their content', () => {
    render(
      <>
        <Hero label="open source" title="learn go" actions={<a href="#x">go</a>}>
          lead
        </Hero>
        <StatStrip stats={[{ value: '2', label: 'languages' }]} />
        <ContributeCards
          ways={[
            { name: 'write a lesson', description: 'd', href: '/x', action: 'read the format' },
          ]}
        />
        <CtaBand title="join" actions={<a href="#y">y</a>}>
          text
        </CtaBand>
        <SiteHeader base="/loopback" nav={[{ href: '/features/', label: 'features' }]} />
        <SiteFooter
          columns={[{ title: 'project', links: [{ label: 'github', href: '/g' }] }]}
          note="MIT"
        />
      </>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'learn go' })).toBeInTheDocument()
    expect(screen.getByText('languages')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'read the format →' })).toHaveAttribute('href', '/x')
    expect(screen.getByRole('heading', { name: 'join' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'features' })).toHaveAttribute(
      'href',
      '/loopback/features/',
    )
    expect(screen.getByRole('navigation', { name: 'project' })).toBeInTheDocument()
  })
})

describe('PageHead and ProjectList', () => {
  it('renders the head with its action and the project cards', () => {
    render(
      <>
        <PageHead label="features" title="what it does" actions={<a href="#a">go</a>}>
          answer
        </PageHead>
        <ProjectList
          projects={[{ name: 'Shell', builds: 'a shell', languages: ['go'], first: true }]}
        />
      </>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'what it does' })).toBeInTheDocument()
    expect(screen.getByText('✓ first version')).toBeInTheDocument()
  })
})

describe('ContentTypeCard', () => {
  it('prints status and place as words and shows the preview', () => {
    render(
      <TypeGrid>
        <ContentTypeCard
          name="flashcards"
          where="on your phone"
          status="later"
          preview={<p>front</p>}
        >
          Recall it.
        </ContentTypeCard>
      </TypeGrid>,
    )
    expect(screen.getByText('· later · on your phone')).toBeInTheDocument()
    expect(screen.getByText('front')).toBeInTheDocument()
  })
})

describe('IdeDemo', () => {
  const script = {
    title: 'goland · redis-server',
    meta: 'go · lesson 04',
    lessonTitle: 'Parse a simple string',
    objective: 'Return the text after the + prefix.',
    file: 'resp/parse.go',
    lines: ['func f() {', '    return "", nil', '}'],
    editIndex: 1,
    attempt: '    return in, nil',
    fix: '    return strings.TrimPrefix(in, "+"), nil',
    command: 'go test ./...',
    testName: 'TestParseSimpleString',
    expected: '"OK"',
    got: '"+OK"',
    next: 'Trim the prefix.',
    xp: 50,
    level: 1,
    xpBefore: 150,
    target: 500,
    streakBefore: 3,
    review: {
      file: 'a.go',
      lines: ['x', 'panic(err)'],
      flagIndex: 1,
      note: 'n',
      fix: 'return err',
    },
    quiz: { question: 'q?', answer: '+PONG', reply: 'quiz' },
    card: { front: 'f', back: 'b' },
  }

  it('shows the finished loop with reduced motion: fixed code, passing check, xp', () => {
    window.matchMedia = () =>
      ({
        matches: true,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList
    render(<IdeDemo script={script} />)
    const demo = screen.getByRole('group', { name: 'the plugin, playing one loop' })
    expect(demo).toHaveTextContent('strings.TrimPrefix')
    expect(demo).toHaveTextContent('✓ pass TestParseSimpleString')
    expect(demo).toHaveTextContent('+50 xp')
    expect(demo).toHaveTextContent('200 / 500 xp')
    expect(demo).toHaveTextContent('review · ide + phone')
    expect(demo).toHaveTextContent('quiz · phone')
    expect(demo).toHaveTextContent('flashcards · phone')
  })
})

describe('SiteHeader navigation', () => {
  it('marks the current section when it scrolls into view', async () => {
    let callback: IntersectionObserverCallback = () => {}
    globalThis.IntersectionObserver = class {
      constructor(cb: IntersectionObserverCallback) {
        callback = cb
      }
      observe() {}
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return []
      }
    } as unknown as typeof IntersectionObserver
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
      unobserve() {}
    }
    window.matchMedia = () =>
      ({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList
    const { act } = await import('@testing-library/react')
    render(
      <>
        <section id="try" />
        <SiteHeader base="/loopback" nav={[{ href: '/#try', label: 'try it' }]} />
      </>,
    )
    expect(screen.getByRole('link', { name: 'try it' })).not.toHaveAttribute('aria-current')
    act(() =>
      callback(
        [
          {
            isIntersecting: true,
            target: document.getElementById('try'),
          } as unknown as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver,
      ),
    )
    expect(screen.getByRole('link', { name: 'try it' })).toHaveAttribute('aria-current', 'location')
  })
})

describe('Illustration', () => {
  it('renders every drawing as decorative line art with no hard-coded colors', () => {
    expect(illustrationNames.length).toBeGreaterThanOrEqual(13)
    for (const name of illustrationNames) {
      const { container, unmount } = render(<Illustration name={name} />)
      const svg = container.querySelector('svg')
      expect(svg, name).toHaveAttribute('aria-hidden', 'true')
      expect(svg?.innerHTML, name).not.toMatch(/#[0-9a-f]{3,8}\b/i)
      for (const el of svg?.querySelectorAll('[fill]') ?? []) {
        expect(['none', 'currentColor'], name).toContain(el.getAttribute('fill'))
      }
      unmount()
    }
  })

  it('appears on cards when asked for', () => {
    const { container } = render(
      <>
        <ContributeCards
          ways={[{ name: 'w', description: 'd', href: '/x', action: 'go', illustration: 'report' }]}
        />
      </>,
    )
    expect(container.querySelector('.lb-ways__item .lb-illo--small')).toBeInTheDocument()
  })
})
