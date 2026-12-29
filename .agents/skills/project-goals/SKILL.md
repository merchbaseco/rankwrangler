---
name: project-goals
description: Define success and stopping criteria for RankWrangler features, performance work and subsystem reviews.
---

# Project goals

Help Merch sellers and their agents judge demand and competition quickly with evidence they can trust.
Pick the outcome the work should improve and the behavior it must preserve.

- **Explore.** Aim for a usable grid within one second on representative searches at existing cost.
  Compare first searches after idle with repeats. Time the full dashboard separately, including counts and charts.
- **Catalog and history.** Count each listing family once. Track coverage and overdue refreshes by
  priority. Check the last successful fetch to judge freshness. Unchanged ranks can have sparse history.
- **Collection.** Track completed refreshes, queue age and provider spend together. Backfills should
  leave room for interactive requests and tracked keywords.
- **Clients.** Compare the same Product across the dashboard, extension, CLI and agents. Check rank,
  history and estimate labels. Public reads return a final answer or a retryable error.

Stop when the user problem is resolved. Reopen tuning for a measured regression or recurring customer pain.
