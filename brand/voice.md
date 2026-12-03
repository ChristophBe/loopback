# loopback voice

The brand voice in [README.md](README.md#content-fundamentals) sets the tone: lowercase, literal, no filler. This guide adds the words that are specific to loopback. Use them in the product, the web app, the documentation and the pages site, so a learner meets the same word for the same thing everywhere.

## Core idea

loopback is an open source coding trainer. You learn a language by building a real project in a real environment: your own IDE, your own toolchain, your own repository. The name is the learning cycle: you change code, run checks, read the result and go around again.

## Vocabulary

| Word | Means | Use instead of |
|---|---|---|
| loop | One daily cycle: read the task, change the code, run the checks, read the trace. About 5 minutes. | lesson session, round |
| lesson | The task inside one loop. One small coding change. | module, unit |
| run | Execute the checks on your own toolchain (`go test`, `cargo test`). | submit, grade |
| checks | The automated tests that decide whether a lesson is done. | grading, validation |
| trace | The explanation after a failing check: what was expected, what was returned, one next step. | error message, feedback popup |
| the path | The fixed order of lessons from easy to hard. You cannot skip ahead. | curriculum, roadmap |
| build | The real project you grow over many loops, such as the Redis-style server. | course project, exercise app |
| review | A bad-code exercise: find out why the code is bad and improve it. | quiz about code smells |
| streak | Consecutive days with a finished loop. | unchanged |
| xp | Points earned for a finished lesson. | score, coins |

`lesson` is the unit of content and `loop` is the unit of time. A lesson belongs to the path, a loop is what you do today.

## Rules

- Pattern for headlines: `learn <language> by building <project>`. Example: `learn go by building a redis-style server`.
- Pattern for time: `one loop a day · 5 min`.
- Say `open source` and link the repository and the licence when you make the claim. Do not use it as a slogan.
- Say what happens in real files and tests: `TestParseSimpleString`, `src/resp.rs`, `go test ./...`. Never describe a feature in the abstract when a concrete example exists.
- Describe gamification by its parts (xp, levels, streaks, daily goal). Do not write "fun", "engaging" or "gamified" as a quality claim.
- Mark anything not shipped as `later`. Never present a planned feature as available.
- Keep the brand rules: lowercase for the name, buttons, labels and meta lines, no exclamation marks, no emoji, results as glyph and word (`✓ pass`, `✗ fail`, `! hint`).

## Examples

| Do | Do not |
|---|---|
| `one loop a day · 5 min` | `Learn at your own pace with bite-sized lessons!` |
| `run checks` | `Submit your solution` |
| `trace: expected +OK\r\n, got an empty reply. Write the reply in handle_set.` | `Oops, something went wrong. Try again!` |
| `the path: 10 lessons, one build, fixed order` | `Explore our flexible curriculum` |
| `✓ pass TestPing · 3 ms` | `Great job, you passed!` |

## Marketing copy

- **Headline pattern:** say what you will build, not what the product is: `learn go and rust by building real projects`.
- **Call to action pattern:** a verb and the place: `star on github`, `pick an issue`, `write a lesson`, `try the loop`. One primary button per view.
- **Claims we can make:** the lesson runs in your IDE, the checks run on your toolchain, the project is real and the code is open source under the MIT licence. Each claim has a source in `goal.md`, `mvp.md` or the repository.
- **No hype:** no `revolutionary`, `ai-powered`, `supercharge`, `unlock` or `master`. Compare with categories (video courses, browser sandboxes) and never name or disparage another product.
- **Numbers:** write them from the content data (`2 languages`, `5 min`). Never invent users, stars or testimonials.
