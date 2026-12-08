---
summary: Defines shared Keepa Product ingestion, freshness guards, automatic eligibility, queueing, and provider-capacity handling.
read_when:
  - changing Keepa normalization, Product freshness, token handling, refresh cadence, or queue retries
  - diagnosing why an ASIN did or did not call Keepa
---

# Keepa Refresh

**Status:** The source-separated Keepa ingestion path and its Product-schema migration are
implemented. The migration must be applied before deployment.

All Keepa Product loads use one normalization and persistence path. A successful payload updates
current Product metrics, merged history series, import provenance, Product freshness, and
obsolete pending Keepa queue work atomically.

## Freshness Contract

`products.keepaFetchedAt` is the refresh-control watermark. It advances only after accepted
persistence. `keepaSourceUpdatedAt` is Keepa's own Product update time and does not control the
RankWrangler schedule.

Every Product load enforces a strict provider guard: the same marketplace and ASIN cannot invoke
Keepa again within 12 hours of a successful fetch. Concurrent loads within one server process join
one in-flight request, and freshness is checked again immediately before provider dispatch.

Import rows retain request, response, error, and token diagnostics. They do not decide when the
Product is stale.

## Automatic Eligibility

Automatic Keepa collection requires an admitted, active Product classified as Merch with a numeric BSR:

| Current root-category BSR | Schedule |
| --- | --- |
| Below 50,000 | Stale after 24 hours; automatic daily collection. |
| 50,000 through 299,999 | Stale after 48 hours; automatic every-2-day collection. |
| 300,000 through 599,999 | Stale after 7 days; automatic weekly collection. |
| 600,000 through 999,999 | Stale after 14 days; automatic biweekly collection. |
| 1,000,000 or higher | On demand only. |
| Missing BSR | No automatic Keepa collection. |
| Classification unknown or non-Merch | No automatic Keepa collection; unknown remains distinct from known non-Merch. |

Every five minutes the scheduled scan tops `keepa_history_refresh_queue` up to about half an hour
of refill (`KEEPA_REFRESH_QUEUE_TARGET_MINUTES` × the observed refill rate, 600 when unknown),
counting what is already queued, with tier-due Products, best BSR first. Only due Products are
queued: refill left over once due work is done expires unspent rather than refreshing Products
early. The read takes the due set from `products_keepa_refresh_due_idx`, a partial expression index
over admitted active Merch Products under 1M BSR keyed by `keepaFetchedAt` plus the tier's interval
(see `product-refresh-due.ts`), so fresh Products are never read; it then excludes work already
queued and sorts the due set by BSR. The queue is unique by marketplace and ASIN.

## Dispatch And Retry

The queue processor runs every minute. It first checks the indexed queue for due work and does not
contact Keepa from an idle dispatcher tick. When work is due, it refreshes the in-memory Keepa
token snapshot when stale and takes as many due products as there are tokens above the live
reserve (one token per product), at most 300 per run. It holds those rows for fifteen minutes and
sends them as batch jobs of up to 100 products each. A full bucket therefore drains within a few
minutes, and the pace then settles at the refill rate (20 a minute on our plan). The cap bounds how
much one run saves, not what Keepa allows.

Each batch job drops products that are no longer due, then makes one Keepa product request for
first-time syncs (full history) and one for incremental syncs (the longest gap among them). Each
returned product is saved in its own transaction, so one bad product fails alone; its import row
records its share of the request's tokens. Provider token counts and refill timing are internal
capacity signals used by operational dashboard surfaces, never part of the public API or CLI
contract.

First successful collection requests up to 3,650 days. Later collections use a staleness-aware
window with a 30-day minimum and overlap buffer. Failed queue work remains with exponential retry
from five minutes up to 24 hours.

## On-Demand Loads

Public `product.history` reads (and `product.get` with `marketData`) serve stored history
immediately whenever `products.keepaFetchedAt` is already set. If an active Merch Product is past
its BSR-tier cadence (`1–14 days` under 1M BSR, or `14 days` at or above 1M BSR when the bucket has
surplus above `live_reserve_tokens` and active `on_demand` queue depth is under 50), the read
enqueues (or promotes) a deduplicated row in `keepa_history_refresh_queue` with
`source = 'on_demand'` (capped at 200 active `on_demand` rows). The per-minute queue processor
dispatches `on_demand` rows ahead of `scheduled` rows into the same batched `fetch-keepa-history-batch`
worker (`workClass: 'history'`, up to 100 ASINs per Keepa call, incremental `days`), preserving the
live token reserve. Deleted, non-Merch, and missing-BSR Products never trigger read-based refreshes.

Only cold Products (`keepaFetchedAt` is null) and explicit dashboard syncs (`loadProductHistory`)
use the high-priority `productHistoryRefresh` Operation worker (`workClass: 'interactive'`),
respecting a 24-hour cooldown after a `RESOURCE_NOT_FOUND` result on non-forced reads. The
dashboard retains its existing source-aware and Operation-shaped contracts. Retryable provider
failures are exhausted in the worker, outside the initiating HTTP request.

## History admission

Migration 0040 locks Product writes, records a baseline receipt and admits every existing identity,
including unknown and non-Merch Products. Eligibility still applies at dispatch. New identities
start `notAdmitted`; receiving incidental history does not create a recurring subscription.

The minute admission job uses measured Product cost and observed refill rate. It plans on the
standing population stored in `product_stats` (one pass over Products every five minutes) plus the
admissions it has made since, which it adds to that row under the lock the pass also takes; BSR and
listing changes since the pass are minutes stale, well inside the 10% margin. With no count, or one
over thirty minutes old, it admits nothing. Its next candidates come from a partial index holding
only the active Merch listings below 1,000,000 BSR that are not admitted. Forecast daily,
two-day, weekly and 14-day obligations must stay below 90% of the daily refill; the rest covers live requests,
first-time history and keyword searches. Capacity pauses new
admissions without revoking existing admissions. Existing eligible history also
pauses new admissions once at least 100 standing listings are overdue and the oldest is seven days
past due (isolated stuck rows stay visible on `oldestOverdueAt` without freezing healthy admission).
Explicit history reads remain available outside standing admission.

## Protected capacity

Every physical Keepa request reserves capacity durably just before dispatch. A batched product
request reserves the measured per-product cost times its product count. The measured cost of each
operation is the 95th percentile of its last 500 settled calls that reported spend, each attempt's
tokens divided by its product count; settlement updates that window in `keepa_measured_costs`, so a
reservation reads one row per operation and index ranges of the last hour and day of attempts, which
are kept for seven days. Errors, empty results
and ingestion failures retain their provider cost; missing accounting retains the reservation for
its rolling window. Provider attempts are independent of Product import success.

Interactive work (someone is waiting on it) is limited only by the physical bucket: it is not paced
or capped in process (background calls run two at a time), and an interactive catalog search starts
in the server process as soon as it is dispatched instead of waiting for a queue worker. While an
interactive attempt is open (created in the last five minutes and unsettled), every background class
yields. An interactive request short on tokens keeps its attempt open and retries every five seconds
for up to ninety, holding no database connection between attempts, so background work cannot take
the refill it is waiting for. After ninety seconds the search is released and stale-operation
recovery re-dispatches it about five minutes later; its caller has already received a retryable
error at its own two-minute deadline.

Keepa refills the bucket every minute and drops tokens older than an hour, so a full bucket wastes
its refill. Background work (history, keyword heads, discovery) may therefore spend the bucket down
to a live reserve, `keepa_capacity_state.live_reserve_tokens` (100 by default, about ten live keyword
searches); there are no hourly per-class shares. Change the reserve with one update of that column,
without a deploy, and raise it if live requests start waiting.
Initial caps are fifty head requests and twenty discovery requests per day,
with at most ten discovery requests per keyword per day. SP-API listing acquisition has a separate measured-rate budget; see [catalog search](catalog-search.md).
Unknown costs permit only bounded interactive measurements; background work waits for measurements.

Listing breadth comes from SP-API without enrolling every discovered Product in Keepa. Active Merch
Products without BSR receive bounded SP-API probation and later cold rechecks. A non-Merch Product
that only Keepa has observed gets one SP-API check, since Keepa cannot classify a variation parent
from its children. Other non-Merch and deleted Products do not enter an automatic blindspot sweep.
