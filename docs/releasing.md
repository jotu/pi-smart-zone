# Releasing

A release is a versioned Git tag, not a GitHub Release or an npm publication. Releases are optional and unscheduled. This workflow uses only Node.js built-in modules, plus Git, mise, and an authenticated GitHub CLI (`gh`). It requires permission to push branches and tags and create pull requests on `origin`. The configured `origin` must be a github.com HTTPS or Git SSH URL with a single matching fetch and push destination.

## 1. Prepare a release PR

From the repository root on a clean `main` matching `origin/main`, run:

```sh
mise run release:prepare patch --notes '- Describe the change'  # or minor or major
```

The first release is `0.1.0` regardless of the argument. Later releases increment the selected part of the highest remote `vMAJOR.MINOR.PATCH` tag, resetting lower parts to zero. The current package version must match that tag before preparing another release.

Provide non-empty release notes with `--notes`. They are public and may appear in shell history; do not include sensitive information. For multiple lines, quote the argument, for example `--notes $'### Changes\n\n- First change\n- Second change'` in Bash. Use `###` for subsections: level-two headings (`##`) are reserved for version entries.

The task fetches tags, verifies the worktree and versions, authenticates `gh`, runs `mise run check`, and checks whether it can push. It creates and switches to `release/v<VERSION>`, updates `package.json`, `package-lock.json`, and `CHANGELOG.md`, reruns checks, commits, pushes the branch, and opens a PR against `main`. Review and, if needed, edit the changelog notes in the PR before merging. If the task fails after creating the branch, it leaves the branch and any changes in place for inspection; it does not automatically clean up.

## 2. Tag the merged version

After merging the PR, switch to `main`, fast-forward it from `origin`, and run:

```sh
mise run release:tag
```

The task verifies that `main` is clean and matches `origin/main`, that the package and lockfile agree, that the version is newer than existing remote version tags, and that exactly one non-empty changelog entry exists for it. It runs checks, then creates and pushes an annotated tag pointing to the current `main` commit, with the merged changelog notes as its message. If other changes have reached `main` since the PR merged, they are included in the tag. The task rechecks `main` before pushing, but cannot lock it against concurrent updates during the push. If the push fails after the tag was created, inspect the tag, its remote status, and `main` before retrying the push shown in the error message.

## Use a tagged version

Add a pinned source to the `packages` array in the Chezmoi-managed Pi settings:

```json
"git:github.com/jotu/pi-smart-zone@v0.1.0"
```

Update that pin to adopt a later tag. Pi reads package changelog entries using version headings such as `## [0.1.0]`. The preparation task writes the notes you supply under the new version; it does not generate notes from commits.
