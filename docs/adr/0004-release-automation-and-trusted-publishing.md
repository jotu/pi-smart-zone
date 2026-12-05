---
status: superseded by ADR-0005
---

# Release with release-please and npm trusted publishing

Versions, changelog, and tags were to be derived from Conventional Commits by release-please, and npm publishing was to use GitHub OIDC trusted publishing with provenance behind a manually approved `npm` environment, so no long-lived npm token would be needed. Publishing was to remain off until the maintainer set `NPM_PUBLISH_ENABLED=true`. This decision was superseded before npm publication; see [ADR 0005](0005-tag-only-releases.md) and [docs/releasing.md](../releasing.md) for the current workflow.
