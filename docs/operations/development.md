---
summary: How to set up, run, seed, test and preview RankWrangler, including in cloud sessions.
read_when:
  - resuming deferred work or leaving a follow-up
  - setting up a checkout, or an install, sign-in, port or environment variable misbehaves
  - filling a local or cloud database with synthetic data
  - checking a website or extension change in a browser
  - changing the Quality workflow or the `check` scripts
---

# Development

## Open follow-ups

Keep only commitments blocked on a specific event. Give the owner, trigger, risk, exact check,
action and exit condition so the next person can close it without the original conversation.

- **Dataset collection · RankWrangler maintainer, after the first full day on 2026-12-31 UTC.**
  Check Stats → Data health (`/status?view=health`) against Dec 29. About 850k unranked listings
  were overdue (sample estimate), 0–3 ranked listings were a day late, and Keepa had roughly
  117–166 tokens/day of headroom. Check the hourly overdue counts and `reprocess-stale-products`
  output for extra unranked rechecks. If ranked coverage slips, disable extra rechecks. If the
  backlog keeps growing, inspect throttling and job throughput before buying capacity. Close when
  unranked overdue counts fall, daily coverage holds and Keepa headroom stays nonnegative.

## Set up and run

```bash
bun run setup
bun run --filter @rankwrangler/server exec docker compose -f compose.yml up -d postgres
bun run db:seed:dev
bun run dev
```

- **Rerun `bun run setup` after any dependency change,** then restart the website server. Lifecycle scripts
  are disabled, so a plain `bun install` leaves HeroUI Pro as an empty stub.
- **There is no `.env` file.** `.env.schema` is the contract, 1Password holds the values, and the first
  command of a session asks for approval. A leftover `.env` breaks the 1Password reads with a misleading
  error.
- **A new variable goes in four places:** `.env.schema`, `apps/server/src/config/env.ts`, Compose, and
  `Dockerfile.caddy` for a `VITE_` value. `bun run env:contract` names what is missing.
- **Background jobs are off locally.** Use `bun run dev:jobs` when the task needs them.
- **Ports come from `dev-port`** for anything beyond the defaults (server 8080, website 5173).

To run the whole stack in Docker, the image build also needs the install tokens:

```bash
for name in MERCHBASE_GITHUB_NPM_TOKEN MERCHBASE_HUGEICONS_LICENSE_KEY HEROUI_PRO_CICD_TOKEN; do
  export "$name=$(RANKWRANGLER_RESOLVE_INSTALL_TOKENS=true bunx varlock printenv "$name")"
done
bunx varlock run -- docker compose -p rankwrangler -f apps/server/compose.yml up --build
```

## Synthetic data

`bun run db:seed:dev` writes one recent week of Products, keywords, searches and logs. Run it again to move
the week to today.

- **It is what signs you in.** It grants the development user access, and without it every dashboard read
  returns `UNAUTHORIZED` and the pages look empty.
- **It only runs against this machine,** and has no override, because some local setups point at production.
- **It can delete one kind of real row:** a search you ran for a term the seed also uses.

## Checks

| When | Run |
| --- | --- |
| Before every push; CI runs the same | `bun run check:fast` |
| Before landing server or website work | `bun run check` |
| After touching SQL, migrations or jobs | `bun run --filter @rankwrangler/server test:catalog-db` |
| After changing the public API | `bun run cli:build && bun run cli:test:e2e` |

- **Quality stays light on purpose.** It answers in about a minute and builds nothing; the deploy builds the
  image. Put new weight in `check` or the separate `Database` job.
- **Run server tests through `bun run test:server`.** Bare `bun test` lacks the test environment, so one
  import throws and unrelated files fail with `Cannot access 'appRouter' before initialization`.
- **`tooling/zknicker-lint` is a built copy of the shared lint preset.** Change the source in
  `~/Programming/agents/packages/lint` and copy the build here. It is vendored because CI and the image
  build can't reach that repo.
- **Use the Bun version in `packageManager`.** On 1.4.2, three tests in `trpc-websocket-auth.test.ts` fail
  because its WebSocket client drops the `Origin` header.
- **A Gitleaks finding on a fake value:** use an obvious placeholder, or allow that one path and pattern.
  Never switch off history scanning.

## Look at it in a browser

- **Website:** open the `dev-port` URL and it signs itself in. If access is refused, check that the database
  is local, migrated and seeded. The server logs `[Auth] <code> <path>`.
- **Extension:** `bun run extension:preview:chrome` shows every popup, badge and chart state with fake data.
  It proves nothing about permissions, background messages or running on Amazon; load the built extension
  for those.
- **`packages/history-chart` draws in both,** so check both after changing it.

## Cloud sessions

Claude and Cursor sessions set themselves up from `.agents/cloud/`: `install.sh` installs, and `start.sh`
starts PostgreSQL on 5433 and seeds it. `bootstrap.sh` is a fleet copy, so change it in `zknicker/agents`
(`cloud-agent-setup` skill). Values come from the `Development` vault through
`CLOUD_AGENTS_DEVELOPMENT_OP_TOKEN`. Codex worktrees have no 1Password access and can run only `env:check`,
`env:contract` and `test`.

`bun run dev` fails without a terminal, so start the servers in the background:

```bash
bunx varlock run -- node_modules/.bin/concurrently -k -n server,website \
  "bun run --filter @rankwrangler/server dev" "bun run --filter @rankwrangler/website dev"
```

Wait for `Development identity: Local development principal`, then take a screenshot:

```bash
capture-page http://localhost:5173 /tmp/rankwrangler.png --settle 8000
```

In a Cursor terminal, run `. .agents/cloud/env.sh` before `test:catalog-db`.
