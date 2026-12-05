---
status: accepted
---

# Release with version PRs and Git tags

A hobby project needs a reproducible Pi package pin without npm publication or a formal GitHub Release. A release PR updates the package version and lockfile; after review and merge, a separate task tags the current `main` commit. This replaces [ADR 0004](0004-release-automation-and-trusted-publishing.md) and keeps the release decision explicit while allowing protected `main` to be updated through a PR.
