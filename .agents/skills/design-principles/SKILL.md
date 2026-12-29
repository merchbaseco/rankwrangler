---
name: design-principles
description: Choose between product, data and architecture tradeoffs in RankWrangler. Use when deciding what to build, preserve or simplify.
---

# Design principles

- **Show evidence.** Sellers judge opportunity. Keep observations, estimates and unknowns distinct.
- **Keep answers in context.** Serve stored Products and history during refresh. Never show one
  search's chart under another. Keep history through partial updates. Failed refreshes must never
  extend cache expiry.
- **Require fresh evidence to commit resources.** Check capacity and recent population counts.
  Fresh queue counts alone cannot justify new recurring work. Respect shared server limits and retry times.
- **Preserve intent.** Planner estimates may change how we search. Keep the requested order and pagination.
  Fall back to the full query if a shortcut could miss results. Check each view's filters before sharing work.
- **Prefer fewer moving parts.** Give each fact one owner. Remove redundant work before adding a cache,
  a special case or another datastore.
