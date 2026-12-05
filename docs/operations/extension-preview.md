---
summary: Defines the local Chrome-extension UI preview, its mocked runtime boundary, and required verification after UI changes.
read_when:
  - changing extension popup, content, history, options, or install UI
  - debugging extension components outside the browser-extension runtime
---

# Extension Preview

Run from the repository root:

```bash
bun run preview:chrome
```

The preview serves `apps/extension/preview.html` with mocked extension APIs. It covers popup and
content states, Product history, the options shell, and the install shell without rebuilding and
reloading the installed extension.

The Rank history section mounts the search badge's history popover inside a shadow root with the
content stylesheet, as the content script does, and draws every chart state in place: a full
two-and-a-half-year history with price, a three-week history, empty, error, and loading. The
mocked `fetchProductHistory` answers from `src/scripts/preview/mock-product-history.ts`, keyed by
the preview ASINs there.

The chart itself is `@rankwrangler/history-chart` (`packages/history-chart`), shared with the
website's Product page. A change to its drawing or `rank-chart.css` shows in both; check the
website's rank chart as well as this preview.

When a previewed component starts using another extension API, extend the preview runtime shim.
After UI changes, verify the affected states render and the console has no extension-runtime or
asset errors.

Preview data is local and mocked. It does not prove background scripts, content-script injection,
permissions, or live browser integration.
