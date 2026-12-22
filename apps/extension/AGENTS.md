# RankWrangler extension

Vite, React and Tailwind, built to `dist/`. Safari wraps the same build
([guide](safari-extension/README.md)).

- **UI changes:** update the preview surfaces in `src/scripts/preview/` in the same change, then check them
  with `bun run extension:preview:chrome`.
- **Never change the manifest key or production addresses** without asking. The key fixes the Chrome id
  ([release](../../docs/operations/extension-release.md)).
- **The service worker owns Product data and talks to the server only through hosted MCP.** Content scripts
  never hold credentials or call the API.
- **Each badge gets its own shadow root,** so Amazon's CSS can't reach it. They share one stylesheet.
- **Amazon redraws result tiles.** `search-injector.ts` must cope with a tile that vanishes or comes back.
- **Fresh for 6 hours, usable for 48.** A failed fetch falls back to the old entry. Sign-in, access and
  usage-limit failures don't retry.
- **No machine secret goes in the bundle.** Public build values come from the root `.env.schema`.
