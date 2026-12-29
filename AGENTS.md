# AGENTS.md

RankWrangler collects Amazon Product data for Merch sellers and serves it to a dashboard, a browser
extension, a CLI and agents. [CONTEXT.md](CONTEXT.md) lists the terms that mislead.

Run `bun run docs:list` first. It is short, and says when to read each doc. If a doc and the code disagree,
trust the code and fix the doc in the same change.

For tradeoffs use [design-principles](.agents/skills/design-principles/SKILL.md). To define success use
[project-goals](.agents/skills/project-goals/SKILL.md). To test an idea or diagnose a problem use
[empirical-research](.agents/skills/empirical-research/SKILL.md).

## Before editing

- Something looks odd, missing or inconsistent: check [decisions](docs/decisions.md) before fixing it.
- **A vendor integration (Amazon, Keepa, Jev, Cloudflare):** read [providers](docs/providers.md) and the
  `// WARNING:` lines at the code. Check the facts you rely on against the vendor's live docs. Fix or delete
  what is wrong, and add what you learn with the date.
- Sign-in, hosts or access: [authentication](docs/internals/authentication.md).
- Website UI: the `heroui-react-pro` and `heroui-pro-design-taste` skills and the HeroUI Pro MCP. Look for an
  existing component before writing CSS.

## Where things run

- `apps/server`: Fastify and tRPC API, MCP, background jobs, PostgreSQL through Drizzle. It makes every
  provider call.
- `apps/website`: the dashboard. `apps/extension`: Chrome and Safari ([its rules](apps/extension/AGENTS.md)).
- `apps/autocomplete-worker`: a Cloudflare Worker that relays Amazon autocomplete.
- `packages/http-client`, `packages/cli`: the public client and `rw`. `packages/history-chart`: the chart the
  website and extension share.

## Rules the code doesn't show

- **A push to `main` deploys to production** once Quality passes, docs included
  ([deployment](docs/operations/deployment.md)).
- **Never write or generate a migration.** Edit the schema in `apps/server/src/db/`, then ask Zach to run
  `bunx drizzle-kit generate`. Keep `apps/server/init.sql` in step.
- No compatibility shims, deprecation paths or special errors for removed things.
- APIs are tRPC only. `api.public.*` is for customers and `api.app.*` for the dashboard. Each procedure has
  its own file.
- Never add a `.env`. `.env.schema` is the contract and 1Password holds the values. If a secret reaches Git,
  revoke it before cleaning the history.
- When you change `packages/http-client` or `packages/cli`, bump the version
  ([releases](docs/operations/releases.md)).
- Website styling goes in the first place that works: a token, then an override in
  `apps/website/src/styles/theme/`, then a class there, and a class at the call site only for a true
  one-off. Don't restyle a HeroUI component's padding or gap where you use it.
- Keep source files under 300 lines. A few older ones are over.
- No comments: lint allows only a one-line `// WARNING:`. When you find a trap the code doesn't show, add a
  lint rule or a test that catches it. If neither can, write that line beside the code.
- `bun run lint` runs the shared `@zknicker/lint` preset and this repo's own rules in `lint/`, each with
  `.cases.mjs` tests. Exceptions sit in the config with a reason.

## Follow-ups

Check [open follow-ups](docs/operations/development.md#open-follow-ups) when starting related work.
Settle decisions with existing evidence or check them in the same change. For recurring questions,
leave a reusable check. Avoid temporary instrumentation and cleanup tasks. If work truly depends on a
later event, record it there before landing and remove it once verified.

## Checks

- `bun run check:fast` before every push, and `bun run check` before landing server or website work. SQL, jobs
  and API changes need [more](docs/operations/development.md#checks).
- Look at UI changes in a browser.
- Linear issues get the `RankWrangler` label.
- Cloud sessions: [setup](docs/operations/development.md#cloud-sessions).

## Docs

Write a doc only for what the code can't show: a reason, a trap, or a production or vendor fact. Put it in an
existing file. No ADRs, specs, plans or feature descriptions.
