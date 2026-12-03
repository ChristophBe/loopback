# Deployment

`compose.yaml` has two profiles. `dev` is the local stack (`make up`, see the [Makefile](../Makefile)). `prod` runs the production images and is what the VPS starts (see [Deployment](../architecture.md#deployment)). The prod services end in `-prod` and share nothing with the dev services except the `db-data` volume name, so the dev sign-in, the published `db` and `mailpit` ports and the source mounts cannot reach production.

```sh
# .env holds the variables below; never reuse the development values of deploy/.env.example
CONTENT_SHA="$(git rev-parse HEAD)" docker compose -f deploy/compose.yaml --profile prod --env-file .env up --build -d --wait
```

Use a project name of your own (`-p`) when a dev stack runs on the same machine: its `db-data` volume holds the dev password.

What the profile does:

- `api-prod` and `import-prod` use the `prod` stage of `backend.Dockerfile` (Alpine, static binary, user `app`). `web-prod` uses the `prod` stage of `web.Dockerfile` (unprivileged nginx serving the built SPA with a fallback to `index.html`).
- `migrate-prod` and `import-prod` must complete before `api-prod` starts. `import-prod` reads `content/` read-only.
- `api-prod` listens on `127.0.0.1:${API_PORT}` and `web-prod` on `127.0.0.1:${WEB_PORT}` for the reverse proxy, which forwards `/api` to the API and the rest to the web app. `db-prod` publishes no port and there is no `mailpit`. TLS and the proxy are not part of this file.
- There is no credential-free sign-in route: the `dex` provider exists only in the dev profile.

## Environment variables

Compose reads them from the shell or from `--env-file`. Variables without a default are secrets or deployment URLs: set all of them. Compose does not fail when one is unset, because it interpolates the dev services too, so check `docker compose --profile prod config` for warnings. The API refuses to start without a valid `JWT_SECRET`.

| Variable | Default | Purpose |
|---|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | none | Database credentials and name. |
| `JWT_SECRET` | none | Signs the access tokens, at least 32 bytes. Generate it, for example `openssl rand -base64 48`. |
| `JWT_ACCESS_TTL` | `15m` | Access token lifetime. |
| `REFRESH_TOKEN_TTL` | `720h` | Refresh token lifetime. |
| `WEB_BASE_URL` | none | Public URL of the web app, for example `https://loopback.example`. Used in magic links and the OAuth redirect. |
| `OAUTH_BASE_URL` | none | Public API base, `<origin>/api/v1`. Register `<OAUTH_BASE_URL>/auth/oauth/{github,google}/callback` with the providers. |
| `OAUTH_GITHUB_CLIENT_ID`, `OAUTH_GITHUB_CLIENT_SECRET` | none | GitHub OAuth app. A provider without both values is disabled. |
| `OAUTH_GOOGLE_CLIENT_ID`, `OAUTH_GOOGLE_CLIENT_SECRET` | none | Google OAuth client. |
| `SMTP_HOST`, `SMTP_FROM` | empty | Mail server and sender of the magic links. Without `SMTP_HOST` the magic-link endpoints answer 501. |
| `SMTP_PORT` | `587` | Mail server port. |
| `SMTP_USERNAME`, `SMTP_PASSWORD` | empty | Mail server credentials. |
| `MAGIC_LINK_TTL` | `15m` | Magic link lifetime. |
| `CONTENT_SHA` | empty | Git SHA of `content/`, recorded by the import. The container has no git. |
| `API_PORT` | `8080` | Loopback port of the API. |
| `WEB_PORT` | `8081` | Loopback port of the web app. |

The local stack reads the same variables plus `DB_PORT`, `MAILPIT_UI_PORT` and `MAILPIT_SMTP_PORT`, with development defaults from [.env.example](.env.example).
