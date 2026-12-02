# Metrics

The MVP measures its [success criteria](../mvp.md#success-criteria) with SQL queries on the backend database. No third-party tracker is used. The queries live in [`backend/reports/`](../backend/reports) and only select counts.

## Run the reports

Start the local stack, then run the reports:

```sh
make up
make report
```

`make report` runs every `backend/reports/*.sql` file against the database of the local stack and prints one result table per query, headed by `== <query name>`. To run a single query, pipe its file to `psql` in the `db` container:

```sh
docker compose -f deploy/compose.yaml --env-file .env exec -T db \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backend/reports/completions_per_day.sql
```

## Queries

| Query | Success criterion | Tables |
| --- | --- | --- |
| `completions_per_day` | Daily lesson completion is measurable. | `completions` |
| `completions_per_lesson` | Daily lesson completion is measurable (where learners finish or drop off). | `completions`, `lessons`, `courses` |
| `sign_ins_per_day` | Supports "learners come back": how many learners are active on each day. It does not detect consecutive days. | `sessions` |
| `streak_learners` | Learners come back on consecutive days. | `streak_days` |

### `completions_per_day`

Lesson completions per UTC day and the number of distinct learners who completed a lesson that day. Reads `completions`. Repeat completions of a lesson (`awarded` is false) are counted in `completions` too, so read `learners` for the number of people.

### `completions_per_lesson`

Completions and distinct learners for each lesson, ordered by language, project and lesson order. Reads `completions`, joined with `lessons` and `courses`. Compare the `learners` column, not `completions`, between neighbouring lessons: a drop shows where learners stop.

### `sign_ins_per_day`

The number of learners who signed in or refreshed their token per UTC day, and the number of sessions. Reads `sessions`.

Caveat: every token refresh rotates the refresh token into a new `sessions` row. The `sessions` column therefore counts sign-ins and refresh-token rotations, not only interactive sign-ins, and it grows with the refresh frequency and with every sign-in on any device. `learners` counts every learner whose token was refreshed that day, so it measures sign-in activity and not deliberate returns. Treat `sessions` as a count of rotations. For consecutive-day returns use `streak_learners`.

### `streak_learners`

The number of learners with at least one run of two or more consecutive days in `streak_days`. A streak day is a calendar day of the learner's own time zone with a completion, so this query answers the consecutive-day criterion directly. Reads `streak_days`.

## Data protection

No personal data beyond the account is stored for these metrics. The reports select counts only: they never select email addresses or other account fields, and they do not use a third-party tracker.
