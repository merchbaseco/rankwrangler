---
name: design-principles
description: Choose between product, data and architecture tradeoffs in RankWrangler. Use when deciding what to build, preserve or simplify.
---

# Design principles

- **Give sellers evidence.** Leave the opportunity judgment to them. Preserve the difference between
  observed, estimated and unknown across clients. A sales badge gives a lower bound. Missing means unknown.
- **Keep known answers available.** Serve stored Products and history while refreshes run. A failed
  refresh cannot make old data younger. A short fetch must preserve older history.
- **Protect the meaning of a search.** A faster query must honor the requested order, filters and
  pagination. Label estimates. Keep an exact fallback when a shortcut cannot prove the page is complete.
- **Keep the system small.** Give each fact one owner. Route provider work through the server's shared
  limits. Protect interactive reads from background jobs. Remove wasted work before adding a cache,
  a special case or another datastore.

Check [terms](../../../CONTEXT.md) and [decisions](../../../docs/decisions.md) before changing behavior.
