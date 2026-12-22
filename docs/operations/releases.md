---
summary: How to do a version bump and release.
read_when:
  - Zach says "do a version bump", or you are preparing a release, tag or changelog entry
---

# Releases

The server, HTTP client and CLI share one version. If Zach didn't say which kind of bump, ask.

```bash
bun run release:bump <patch|minor|major|X.Y.Z>
bun install
bun run release:collect-changelog-context
```

Add `## vX.Y.Z - YYYY-MM-DD` at the top of `CHANGELOG.md`, using `Added`, `Changed` and `Fixed` as needed.
Say what changed for the person using it. Don't keep an `Unreleased` section.

```bash
bun run release:check && bun run cli:build && bun run extension:build
```

Commit only the version, lockfile and changelog. Pushing the annotated `vX.Y.Z` tag publishes that entry as
the GitHub release. Nothing goes to npm; the last version there is `0.18.0`.

Point out breaking changes: `minor` while the version is `0.x`, `major` after `1.0`. Don't suggest a bump for
anything else.
