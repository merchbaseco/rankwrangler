---
summary: Choices the code makes on purpose but cannot explain, grouped by area. Each one looks like something to fix until you know the reason.
read_when:
  - about to change, simplify, or "fix" behavior that looks odd, missing, or inconsistent
  - proposing an opportunity score, live public search, a new provider script, or a bulk job
  - touching Merch classification, variation families, history, keywords, background jobs, realtime, or the website's look
---

# Decisions

Only choices that are live in the code and that someone would plausibly undo without the reason.
Delete an entry when the code stops doing it. Facts about Amazon, Keepa and other vendors are in
[providers](providers.md). Ideas, history and plans do not belong here.

## What the product promises

- **No opportunity score or "winning niche" label.** RankWrangler supplies evidence. Consumers weigh
  seasonality, competition and brand risk differently.
- **Public reads return final data or a retryable error.** They never expose pending work, freshness,
  Operations or provider names, so every caller doesn't have to interpret half-finished states.
- **Known Products answer from last-known data while a refresh runs.** In 2026-10 a stuck Amazon
  limiter failed reads for Products we already had. The same applies to stored history.
- **An unfinished short name or cutout reads as none, not as an error.** They are decoration, and
  generation continues for the next request.
- **Listing status is only `active` or `deleted`, and says nothing about stock.** Buyability needs its
  own field.
- **Search runs never change.** They record what a source showed at that moment. Bad rows are dropped
  without renumbering, so gaps in placement are honest.
- **Search runs are not a rank tracker.** They cover the first page, collected when someone cares.
- **Only MCP search collects a term nobody has searched before.** The tRPC search reads the database
  and never calls a provider.
- **Provider attempts store no URL, payload or error text,** and are kept for seven days.

## Products

- **One Product per variation family.** Variants share the parent's sales rank, so separate rows meant
  duplicates and repeat fetches. A variant's title names its size and color, so it only fills gaps.
- **Merging two families keeps Merch if either row is Merch.**
- **`isMerchListing` is a plain boolean.** A Product nobody has checked reads as `false`.
- **Keepa decides Merch only where Amazon would agree,** so the two sources never flip a Product back
  and forth.
- **A Merch parent takes its first child's verdict.** Most parents carry no package data.
- **Part numbers are not Merch evidence.** Other sellers use the same 11-character shape, and one match
  used to flag a whole family for good.
- **A UPC does not rule out Merch.** Licensed Merch (Marvel, NBC) carries one.
- **The hazmat and battery checks stay.** Without them, Under Armour and Polo Ralph Lauren parents pass.
- **The Merch badge on the Amazon page is the ground truth** for changes to these rules. The last full
  run checked 153,522 Products on 2026-11-02 and 03. One known miss remains: a Linkin Park hoodie family
  with the same evidence as licensed Merch.
- **Niche classification in the background is switched off,** so an unclassified Product is normal.

## History and sales estimates

- **History holds change points.** Sparse points mean the value didn't move, not that we stopped looking.
- **A short fetch never erases older history.** Writes merge by minute.
- **`lowest_point` fills in lazily.** Computing it for every series at once would rewrite the whole table.
- **Sales estimates cover Clothing only,** the category the curve is fitted on.
- **Estimates use the current rank first,** because the 30-day average lags a seasonal surge. The average
  is the fallback.
- **BSR tiers fit Merch shirts, not Amazon as a whole.** In 2026-11 the median shirt ranked about 1.3M,
  and most shirts under 300K showed a "50+ bought" badge.

## Keywords

- **Clicked titles admit apparel only.** Widening the pattern to every Merch product let in searches such
  as "iphone 16 case" and "storage bin". Other products come in through prefixes.
- **Keywords come from real searches.** Phrases invented per product did badly against Zach's own ad data.
- **Scans store Merch and Products we already have.** Skipped results still count toward the page.
- **General scans wait once 1,000 are queued.** Re-checks of tracked keywords are always admitted, so a
  backlog of new keywords can't starve them.
- **A dropped keyword's shelf is as old as its last check.** Sweeping them all isn't worth the reads.

## Background jobs

- **One process makes every provider call.** The limiters live in its memory. In 2026-11 a script with its
  own limiter drew 429s and slowed scans for ten hours. Bulk work queues a server job instead.
- **One waiting or running job per entity.** Jobs re-check their state, so a lost or repeated job does no
  harm.
- **Autocomplete calls leave through a Cloudflare Worker,** so Amazon never sees automated requests from the
  server's own IP. Their daily ceiling is `daily_limit` in the `autocomplete` row of
  `keyword_mining_capacity`, and it is raised there, not in code.
- **Paused means nothing new is admitted.** Work already sent still saves. The weekly import keeps running
  because it uses no scan capacity.
- **Only schedule queues are recreated when their policy changes.** Entity queues hold real work.
- **Never call pg-boss's `getQueueStats`.** It counts all history. Use `countQueuedJobs`.
- **pg-boss stays at 12.14.0.** Production's schema is version 30 and can't go back down (2026-11-02).
- **Job executions are logs, not business state.** Successful runs that did nothing are left out.

## Database and realtime

- **Event logs have no text index.** It would slow about 170,000 inserts a day and still not bound a common
  word. A filtered page can come back short, with a cursor to continue.
- **Event counts are folded 15 minutes behind,** so events that commit late are still counted.
- **Realtime events carry ids, not data,** and are sent inside the transaction that made the change.
- **LISTEN needs the direct database port.** The pooled port can't hold it.
- **The stored-answer lint rule has blind spots:** table names built at runtime, tables passed as
  arguments, and SQL run by hand.

## Website

- **The look is dense and paper-like:** one near-black banner, a filter sidebar, a KPI header and a flat
  grid. Tier colors are the only strong colors on data.
- **Rejected:** airy pages with large type, cel-shaded art, a pannable card table, a terminal-style command
  bar, and new logos. The cowboy hat stays.
- **Not designed yet:** niches, movers, saved lists, mobile layouts, and empty and error states.
- **Mockups:** [main canvas](https://claude.ai/artifact/1D1WxedyFwyRyzM5GtVRPq) and
  [Product page](https://claude.ai/artifact/JQpVfaE8Af4g2ojFwxPFkP). Both are private to Zach.
