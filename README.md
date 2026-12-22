# RankWrangler

RankWrangler collects Amazon Product data for Merch on Demand sellers and the agents that work for them:
sales ranks, prices, history and the searches shoppers make. It shows the evidence and leaves the judgment to
you.

The dashboard is at [rankwrangler.merchbase.co](https://rankwrangler.merchbase.co). The same data is available
through a Chrome and Safari extension, the `rw` command line tool, a typed client and MCP.

## Run it

You need Bun, Docker and access to the 1Password vault. There is no `.env` file.

```bash
bun run setup
bun run --filter @rankwrangler/server exec docker compose -f compose.yml up -d postgres
bun run db:seed:dev
bun run dev
```

Open `http://localhost:5173`. It signs itself in and shows a week of made-up data.

## Use the command line

It isn't on npm. Build it here with `bun run cli:build`, then run `node packages/cli/dist/index.js` as `rw`:

```bash
rw auth set
rw product get B0XXXXXXXX
rw product search "retro gardening shirt"
rw keyword get "retro gardening shirt"
```

`rw --help` lists the rest. For code, use [`@rankwrangler/http-client`](packages/http-client/README.md).

## What's here

| Path | What it is |
| --- | --- |
| `apps/server` | API, MCP, background jobs and database |
| `apps/website` | Dashboard |
| `apps/extension` | Chrome and Safari extension |
| `apps/autocomplete-worker` | Cloudflare Worker that relays Amazon autocomplete |
| `packages/http-client` | Typed client for the public API |
| `packages/cli` | The `rw` command |
| `packages/history-chart` | Rank and price chart shared by the website and extension |

## Where to go next

- [Development](docs/operations/development.md): setup, tests and previews
- [Deployment](docs/operations/deployment.md): a push to `main` goes to production
- [Decisions](docs/decisions.md): why odd-looking things are the way they are
- [Provider facts](docs/providers.md): what Amazon and Keepa do that their docs leave out
- [Terms](CONTEXT.md): words that mislead
- [Changelog](CHANGELOG.md)
