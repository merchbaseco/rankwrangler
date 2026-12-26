---
summary: How production is deployed, checked, rolled back and restored, and the traps in each.
read_when:
  - deploying, rolling back, or checking whether production is healthy
  - rotating a credential, moving or restoring the database, or changing Cloudflare Images or R2
  - production can't reach the database, or runs older code than expected
---

# Deployment

Production is `https://rankwrangler.merchbase.co`, on the Mac mini. Caddy serves the website and passes API,
MCP and health requests to the server. The database is PlanetScale, not the Compose PostgreSQL.

## Deploy

**A push to `main` deploys** once the Quality workflow passes for that commit. To redeploy or roll back,
dispatch `.github/workflows/deploy.yml` with `ref` set to a SHA on `main`. Don't dispatch after a push: the
second deploy stops the server again, and one such double deploy killed a running backfill.

The deploy builds the images, stops the old server, applies migrations, then starts the new server. It waits
up to ten minutes for `/health/live` to report the new SHA.

- **A failed migration leaves the server stopped.** Look at the schema before starting an old image.
- **Rolling back code does not roll back the schema.**
- **Restarting a container does not reread 1Password.** It keeps the values from the last deploy, so a
  rotated credential needs a redeploy.

```bash
bun run deploy:dry-run   # resolves every secret and renders Compose; changes nothing
bun run deploy:verify    # compares the running containers' variables with the schema
```

## Check it

```bash
curl -s https://rankwrangler.merchbase.co/health/live
```

- `/health/live` says the process and database answer, and which commit is running.
- `/api/health` also covers Keepa and Amazon. It fails when at least three calls in 15 minutes got no answer.
  Being throttled counts as an answer, and a backlog is not a failure.
- `POST /mcp` without a token should return `401` with a `WWW-Authenticate` header. If it returns the
  website, Caddy's exact path list is wrong.
- **`getaddrinfo ENOTFOUND` for the database host** after a network change means Colima's DNS is stale. Run
  `colima restart` on the mini.

## Database

The app uses PlanetScale's pooled port `6432`. Migrations, pg-boss and LISTEN use the direct port `5432`,
which allows 25 connections, three of them reserved. Two servers overlap during a deploy, so count both.

If you ever restore or move it:

- **Compare two copies only when both run the same app revision,** with all writers stopped.
- **Never replay `apps/server/init.sql` on PlanetScale.** It is for a new local stack. Restore a dump that
  holds the `public`, `drizzle` and `pgboss` schemas. Without `drizzle`, the next deploy replays every
  migration over the data.
- **Don't start the app against a copy you are comparing.** pg-boss changes its schema at startup even with
  the job runner disabled.
- **Once the new database takes writes, switching back loses them.** Plan how to carry them over first.
- The role needs permission to create schemas, for Drizzle and pg-boss.
- The PlanetScale Compose file uses `!reset`, which needs Docker Compose 2.24.4 or newer.

## Schema changes

Edit the Drizzle schema, then ask Zach to run `bunx drizzle-kit generate`. Don't write migrations by hand.
Keep `apps/server/init.sql` in step for new stacks.

Production already has five indexes built concurrently on 2026-12-25 and a sixth on 2026-12-26.
Before applying the generated migration, check validity and definitions for `products_title_idx`,
`products_top_title_idx`, `products_sales_title_idx`, `products_history_population_idx`,
`products_active_variations_unchecked_idx` and `product_history_series_keepa_bsr_idx`.
Use `IF NOT EXISTS` for matching indexes so deploys leave them in place and fresh databases still build them.

## Product cutouts

Cutouts need Cloudflare Images transformations on `rankwrangler.merchbase.co`, with `m.media-amazon.com` and
`images-*.ssl-images-amazon.com` allowed as sources. They are stored in the R2 bucket
`rankwrangler-thumbnails`, served from `images.rankwrangler.merchbase.co`. The token is the 1Password item
`Cloudflare R2 - RankWrangler`; the Atlas R2 token can't reach this bucket.
