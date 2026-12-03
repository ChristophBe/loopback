---
name: pages
description: Update the public GitHub Pages site (pages/) after a feature, scope, project, content or brand change. Use when a ticket has a pages impact, when goal.md, mvp.md or docs/ changed, or when the user asks to update the site.
argument-hint: <what changed, an issue number or "sync">
allowed-tools: Read, Grep, Glob, Edit, Write, Skill, Bash(git diff:*), Bash(git log:*), Bash(gh issue view:*), Bash(gh pr view:*), Bash(make:*), Bash(pnpm:*)
---

Update the site in `pages/` for the change in `$ARGUMENTS`. With `sync`, compare the source documents with the site and fix every difference.

1. **Load the rules.** Read `pages/README.md` (structure and the table of routes, sources and content files), `brand/voice.md`, and the Components section of `brand/README.md`.
2. **Find what changed.** For an issue number run `gh issue view <n>` and read its `Pages impact`. Otherwise run `git diff main...HEAD -- goal.md mvp.md docs README.md brand` and `git log main..HEAD --oneline`. Read the changed source documents in full.
3. **Map changes to content.** Use the table in `pages/README.md` to find the content file for each changed source. Edit the data in `pages/src/content/` first. The site is one page (`pages/src/pages/index.astro`). Add a section there only when the story needs it, keep the page short, and update the section table in `pages/README.md` and `nav` in `content/site.ts`. Do not add routes.
4. **Write like the brand.** Use the vocabulary in `brand/voice.md` (loop, run, checks, trace, the path, build). Write lowercase labels, short literal sentences, no exclamation marks and no emoji. Mark anything not shipped as `later`. Every claim must come from a source document. If a claim has no source, stop and ask.
5. **Respect the marketing layer.** Effects (dot grid, glow, typing, reveal) are allowed on the site only and come from `ui/src/styles/marketing.css`. The page ends in an action: star, pick an issue or write a lesson. Every animated or fetched element has a fallback that reads without JavaScript. Numbers come from content data or the live GitHub API, never from the copy.
6. **Use only the shared UI.** Compose pages from `@loopback/ui`. Add no colors, font sizes or custom components in `pages/`. If a view needs something that is missing, add the component to `ui/` first, with a test, and document its rules in `brand/README.md`.
7. **Check.** Run `make lint-pages test-pages build-pages`, plus `make lint-web test-web` when `ui/` changed. For visible changes run the `run` skill with `make dev-pages`, then check each changed route at <http://localhost:4321/loopback/> in dark and light theme and at phone width.
8. **Report.** List the changed routes and content files, the source document behind each change, and which checks ran. Never describe a check as green that did not run. Do not commit or push unless the user asks.

Rules: never edit generated files (`ui/src/gen`), never change a source document to match the site (the documents are the source of truth), and never publish a planned feature as available.
