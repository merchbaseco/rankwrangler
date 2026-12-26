---
summary: How to measure dashboard and agent (MCP) latency, and what the numbers mean.
read_when:
  - Explore, Keywords or a Product page feels slow, or a change may affect read latency
  - a change may affect how long agents wait on MCP search, Keepa pacing or catalog-search workers
---

# Latency

## Dashboard, on production

In a signed-in dashboard tab, paste [`scripts/dashboard-latency.js`](../../scripts/dashboard-latency.js)
into the console and run `await rwLatency()`. Compare runs from the same network, a few minutes after a
deploy, because a fresh process has cold caches.

- `adminStatus` does nothing but authorize, so its time is the floor for any request.
- Each sequential query costs a round trip to PlanetScale, about 20 ms. Use one statement per read, or run
  independent reads with `Promise.all`.
- If `authP50` or `serverP50` grows while query plans stay the same, requests are waiting for a connection.
- Explore counts and seasonality share one slot. A cold count took up to 4 seconds on 2026-12-25,
  so the old 3-second queue limit forced the chart to retry. Allow 5 seconds for those reads.
  Pages still get priority and wait at most 1 second in the queue.
- Profile with `EXPLAIN (ANALYZE, BUFFERS)` as described in [database queries](database-queries.md).

## Agents, replayed locally

This replays Factory's recorded MCP calls against a local server. It never touches production, and a stub
stands in for Keepa and Amazon, so it spends no provider calls.

```bash
RW_REPLAY_DB_PORT=5433 apps/server/src/scripts/latency-replay/run.sh --client parallel --lanes 4 --out /tmp/replay.json
```

Run `bun run db:seed:dev` within the day before it. The recording is
`~/.factory/handoff/rankwrangler-latency/calls.jsonl`; `RW_REPLAY_DATASET` overrides it. Keep `--lanes`
fixed between runs, and compare `wall total`.

To match production, set `RW_REPLAY_KEEPA_SEARCH_MS=4000 RW_REPLAY_DB_RTT_MS=20`. Without the database
delay, the default 14 s Keepa time hides about 530 sequential database round trips per live search.
