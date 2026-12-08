---
summary: Records why public reads wait for missing data, serve last-known Product listings with background refresh, and keep dashboard observability separate.
read_when:
  - changing public Product or keyword freshness, refresh inputs, response metadata, or retry behavior
  - deciding whether CLI, MCP, or HTTP callers should receive stale data, Operations, or provider diagnostics
---

# Caller-Synchronous Public Retrieval

Status: Accepted
Date: 2026-08-08

## Decision

Public CLI, MCP, and HTTP operations are caller-synchronous. Each capability owns a tuned server
freshness policy. A current cached result returns immediately; missing or policy-expired data
starts or joins durable work and waits. Only an exhausted request deadline or retryable provider
failure returns a retryable error. Durable work may continue after that caller leaves, and retries
coalesce with it.

Product `get`, `getMany`, and `history` are the exception for data RankWrangler already knows. When
a Product has a resolved listing (active or deleted), a policy-expired `get`/`getMany` read returns
that last-known title, thumbnail, and `amazonListingStatus` immediately and queues a background
refresh that coalesces with any refresh already queued. Likewise, when a Product already has an
accepted Keepa import (`keepaFetchedAt` is set), `product.history` (and `product.get` with
`marketData`) returns stored history immediately; if the Product is past its BSR-tier cadence
(1–14 days under 1M BSR, or 14 days for ≥1M active Merch when Keepa capacity has surplus), it
enqueues a deduplicated background refresh into the batched Keepa history queue. Only a Product
with no resolved listing (for `get`/`getMany`) or no accepted Keepa history yet (for `history` and
`marketData`) waits, bounded by the caller deadline. An upstream stall therefore cannot turn a
Product or history series we already know into a retryable error.

Public callers never receive pending Product data, Operations, polling state, provider
health or timestamps, freshness fields, or a refresh input. `getMany` returns basic listing fields
only and accepts no enrichment. Product `get` enrichment waits up to a bounded deadline (20
seconds) and settles an unfinished or recently failed field as none (`shortName: null`,
`cutoutThumbnail: { status: 'unavailable' }`) while generation continues for the next request:
enrichment is optional decoration, so slowness must never become a retryable error or a polling
loop. Product responses are provider-neutral,
and response shapes do not carry a schema version. `rankwrangler_status` probes connection,
authentication, and supported capabilities only; it is not a data-source health check.

Dashboard observability is a separate app contract. Existing Product-drawer affordances remain and
may explain SP-API and Keepa provenance, last attempt and success, source observation time, supplied
data categories, and the latest error or retry. Those diagnostics help a person understand and
operate ingestion without becoming part of the stable public Product model.

## Tradeoff

Returning stale data in general would reduce request latency and improve apparent availability,
but it would force every agent and integration to interpret freshness and partial-work states
correctly. Waiting makes deadlines more visible and can cost latency, but gives public reads one
reliable meaning: success contains policy-current data. Durable work, coalescing, and
capability-specific policies contain the provider cost without leaking the work lifecycle.

Product listing reads take the other side of that tradeoff. Titles, thumbnails, and listing status
change rarely, so a last-known value is nearly always still correct, while blocking on refresh made
an SP-API stall (2026-10, a wedged Catalog limiter) fail reads for Products already in the catalog.
Callers still never see a freshness protocol: a last-known listing is simply the answer.

## Consequences

- Public consumers handle final data or a retryable error, never a freshness protocol.
- Product `get`/`getMany` listing data and `product.history` series may lag Amazon/Keepa by up to
  one background refresh when already stored.
- A caller that needs short names or cutouts calls `get` once per Product; `get` waits for
  generation up to its deadline and never reports it as pending or retryable.
- Server-wide generation concurrency limits bound AI provider load; time queued behind them counts
  against `get`'s enrichment deadline.
- Server policy can evolve independently for Product, history, Search, and keyword intelligence.
- Dashboard and operator surfaces may remain source-aware without coupling integrations to a
  provider.
- A request deadline detaches the caller; it does not imply that durable work was cancelled.
