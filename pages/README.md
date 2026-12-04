# pages

The public site of loopback, built with Astro and the shared [`ui/`](../ui) library. It is deployed to GitHub Pages at <https://christophbe.github.io/loopback/> by `.github/workflows/pages.yml`.

Run `make dev-pages` to develop and `make build-pages` to build. Use the `/pages` skill to update the site after a feature or content change.

## Rules

- Pages compose components from `@loopback/ui` only. No local colors, font sizes or custom components: add them to `ui/` first.
- Text follows [brand/voice.md](../brand/voice.md): lowercase, literal, the loopback vocabulary.
- Every claim comes from a source document. Planned work is marked `later`.
- Content is data in `src/content/`. Pages read it, so one edit updates every place that shows it.

## Structure

The site is one page, `/`, with anchor navigation. Each section has a `label` meta line, a title and a short body, and the page ends in an action.

| Section       | Answers                                                                        | Source                                              | Content file                                 |
| ------------- | ------------------------------------------------------------------------------ | --------------------------------------------------- | -------------------------------------------- |
| hero          | What is loopback?                                                              | [goal.md](../goal.md)                               | `content/home.ts` (`hero`, `typed`)          |
| `#approach`   | How do you learn here? (project-based, real environment, short gamified loops) | [goal.md](../goal.md)                               | `content/site.ts` (`pillars`)                |
| `#try`        | What does one loop feel like?                                                  | [docs/content-format.md](../docs/content-format.md) | `content/home.ts` (`demo`)                   |
| `#content`    | What kinds of learning content exist, and what is shipped?                     | [mvp.md](../mvp.md), [goal.md](../goal.md)          | `pages/index.astro` (`ContentTypeCard` list) |
| `#contribute` | How do I help?                                                                 | [README.md](../README.md), [docs/](../docs)         | `content/home.ts` (`ways`, `firstSteps`)     |

Each section is a two-column band on wide screens (sticky head left, content right) and stacks on a phone. The background is seamless: bands have no borders and no color change, and are told apart by fading patterns and glows.

Languages and frameworks are not the headline. The site says "starting with go and rust, more later" and puts the approach first.

## Marketing layer

The site may use the marketing surfaces in [brand/README.md](../brand/README.md#marketing-surfaces): dot grid, hero glow, typing animation and one-time reveal. They live in `ui/src/styles/marketing.css`. The web app may use them too, from its own `web/src/components.css`, but not on the lesson, quiz and review screens. The page ends in an action (star, pick an issue, write a lesson) and every island has a no-JavaScript fallback.

The social card is `public/og.png` (1200x630: mark, wordmark and tagline). Re-make it when the tagline changes.

## Updating

1. Change the source document first (`goal.md`, `mvp.md`, `docs/`).
2. Change the matching file in `src/content/` from the table.
3. Run `make lint-pages test-pages build-pages`.
