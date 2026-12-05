# Releasing

A release is a versioned Git tag, not a GitHub Release or an npm publication. Releases are optional and unscheduled. The release script uses Node.js built-in modules, Git, mise, and an already authenticated GitHub CLI (`gh`); its checks also require the tools and locked dependencies in the [development setup](../CONTRIBUTING.md#development-setup). It requires permission to push branches and tags and create pull requests on `origin`. The configured `origin` must be a github.com HTTPS or Git SSH URL with a single matching fetch and push destination.

## 1. Prepare a release PR

From the repository root on a clean `main` matching `origin/main`, run:

```sh
mise run release:prepare patch --notes '- Describe the change'  # or minor or major
```

The first release is `0.1.0` regardless of the argument. Later releases increment the selected part of the highest remote `vMAJOR.MINOR.PATCH` tag, resetting lower parts to zero. The current package version must match that tag before preparing another release.

Provide meaningful release notes with `--notes`. The content check rejects notes consisting only of headings, HTML comments, whitespace, or common Markdown formatting characters; it does not judge their quality. Notes are public and may appear in shell history; do not include sensitive information. For multiple lines, quote the argument, for example `--notes $'### Changes\n\n- First change\n- Second change'` in Bash. Use `###` for subsections: level-two headings (`##`) are reserved for version entries.

The task fetches tags, verifies the worktree and versions, checks `gh` authentication, runs `mise run check`, and checks whether it can push. It refuses to proceed if the target release branch exists locally or remotely, or if the target tag exists locally. It creates and switches to `release/v<VERSION>`, updates `package.json`, `package-lock.json`, and `CHANGELOG.md`, reruns checks, commits, pushes the branch, and opens a PR against `main`. Review and, if needed, edit the changelog notes in the PR before merging. If the task fails after creating the branch, it leaves the branch and any changes in place for inspection; it does not automatically clean up.

## 2. Tag the merged version

After merging the PR, switch to `main`, fast-forward it from `origin`, and run:

```sh
mise run release:tag
```

The task verifies that `main` is clean and matches `origin/main`, that the package and lockfile agree, that the version is newer than existing remote version tags, and that exactly one changelog entry with notes passing the content check exists for it. It also refuses an existing local tag for that version. It runs `mise run check`, then creates and pushes an annotated tag pointing to the current `main` commit, with the merged changelog notes as its message. If other changes have reached `main` since the PR merged, they are included in the tag. The task rechecks `main` before pushing, but cannot lock it against concurrent updates during the push. If the push fails after the tag was created, inspect the tag, its remote status, and `main` before retrying the push shown in the error message.

CI runs additional minimum-Node and latest-Pi checks on pull requests, pushes to `main`, and weekly; pushing a tag does not trigger those jobs.

### Signatures and published tags

The tag task honors Git's signing configuration; it does not require signatures. If tag signing is enabled, Git needs the configured signing key available. Verify a signed tag locally with `git verify-tag v<VERSION>`; GitHub can show a Verified badge when it recognizes the signature and its associated key. Signatures and public keys can be shared publicly; the private key is not part of the tag.

The published `v0.1.1` tag has a malformed signature separator, so Git cannot verify its signature. It remains unchanged; the fix applies to later tags, including the verified `v0.1.2`. The `v0.1.0` tag also remains unchanged and does not contain its retrospectively added changelog entry. Do not move an existing published tag to repair its metadata; release a new version instead.

## Use a tagged version

Add a pinned source to the `packages` array in the Chezmoi-managed Pi settings:

```json
"git:github.com/jotu/pi-smart-zone@v0.1.2"
```

Update that pin to adopt a later tag. Pi reads package changelog entries using version headings such as `## [0.1.2]`. The preparation task writes the notes you supply under the new version; it does not generate notes from commits.
