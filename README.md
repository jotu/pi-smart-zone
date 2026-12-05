# Pi Smart Zone

[![License: MIT](https://img.shields.io/github/license/jotu/pi-smart-zone)](LICENSE)
[![Project Status: Hobby project](https://img.shields.io/badge/Project%20Status-Hobby%20project-blue)](#project-status)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/jotu/pi-smart-zone/badge)](https://scorecard.dev/viewer/?uri=github.com/jotu/pi-smart-zone)
[![CodeScene Average Code Health](https://codescene.io/projects/87515/status-badges/average-code-health)](https://codescene.io/projects/87515)

Pi Smart Zone is a Pi extension that shows the active context usage reported by Pi above the editor. Its labels use heuristics about reasoning drift or context capacity—not guarantees about model quality or context limits. The extension never compacts, resets, or otherwise changes your session; you stay in control.

[Matt Pocock’s skills](https://github.com/mattpocock/skills) discuss the smart zone and dump zone; this extension is inspired by that framing and adapts it into a live context-usage widget. Its thresholds and labels are project-specific heuristics.

## Project status

Pi Smart Zone is a hobby project created with Genie for fun and shared in case it's useful to others. There is no roadmap or commitment to ongoing development, releases, or support.

You're welcome to use it, fork it, and adapt it as a foundation for your own ideas under the [MIT license](LICENSE). Pull requests are welcome, but may not receive a response or be merged.

## Widget states

The widget displays a line of text above the editor; long messages may wrap on narrow terminals:

```text
SMART ZONE · 84,213 tokens
```

For context windows of **200,000 tokens or more**, fixed token-count heuristics are used:

| State | Context usage | Example widget line |
| --- | --- | --- |
| **Smart zone** | Below 125,000 tokens | `SMART ZONE · 124,999 tokens` |
| **Focus drift** | 125,000 through 150,000 tokens, inclusive | `FOCUS DRIFT · 125,000 tokens` |
| **Refocus** | Above 150,000 tokens | `REFOCUS · 150,001 tokens — /compact or /new` |

For **smaller context windows**, the widget shows estimated capacity instead, for example `CONTEXT CAPACITY (estimate) · 30,000 / 40,960 tokens (73%) — consider /compact or /new`. It suggests refocusing at or above 50% of the window. This early warning describes capacity, not reasoning quality or Pi's automatic compaction threshold.

If the token estimate is missing or invalid, the widget shows `CONTEXT USAGE PENDING`. If the token estimate is valid but the context-window estimate is missing or invalid, it shows `CONTEXT LIMIT UNKNOWN` with the token count. The widget reads Pi's current estimate at session start, after each turn and compaction, and when the model or session tree changes. If Pi has no estimate after compaction, it shows pending. Suggestions never run `/compact` or `/new` for you.

## Install

Pi packages can run extension code. Review the source before installing, especially when granting project trust.

### From GitHub

Install the current GitHub version for your user:

```sh
pi install git:github.com/jotu/pi-smart-zone
```

To pin a specific release instead, include its tag, for example:

```sh
pi install git:github.com/jotu/pi-smart-zone@v0.1.2
```

### From a local checkout

From the repository root, install the checkout by its absolute path:

```sh
pi install "$PWD"
```

### Try it for one session

Load the GitHub version for this Pi invocation only; it is not added to your package settings:

```sh
pi -e git:github.com/jotu/pi-smart-zone
```

### Install for one project

Run this from the project where you want the widget. `--local` stores the package declaration in that project's `.pi/settings.json`; Pi loads it after project trust is granted.

```sh
pi install --local git:github.com/jotu/pi-smart-zone
```

## Compatibility

Requires Pi `>=1.5.0 <2` (the version range in `peerDependencies`) and Node.js 22.19 or newer. On pull requests, pushes to `main`, and weekly, CI type-checks and runs tests against both the locked Pi 1.5.0 and the latest compatible Pi 1.x. Widget tests use a mocked Pi API rather than a live Pi session.

## Uninstall

```sh
pi remove git:github.com/jotu/pi-smart-zone
```

Use the same source you installed from, add `--local` for a project install, then restart Pi or run `/reload`.

## Usage and configuration

Once loaded in an interactive Pi session, the widget appears above the editor. There is nothing to configure in this version: the thresholds and labels are fixed heuristics. The extension does not render in print or JSON modes, which have no interactive UI.

## Troubleshooting

- **No widget:** Check `pi list` to confirm the package is installed. Restart Pi or run `/reload` after installing. For a project-scoped install, make sure project trust has been granted. Print and JSON modes intentionally have no widget.
- **`CONTEXT USAGE PENDING` after startup or compaction:** Pi has not provided a current estimate yet. The widget reads the estimate again at the next refresh event, such as a completed turn.
- **The widget appears twice:** An older manually copied extension may still be in an extensions directory, for example `~/.pi/agent/extensions/`. Remove that old `smart-zone` copy and reload Pi, leaving only the package installation enabled.
- **Package installation fails:** Check that the source is spelled correctly and that GitHub is reachable. `pi install` reports installation failures. If Pi warns that a configured package failed at startup, it skips that package's resources and retries at the next start or `/reload`.

## Contributing

Development setup, the `mise run check` quality gate, and commit conventions are in [CONTRIBUTING.md](CONTRIBUTING.md). Design decisions are recorded in [docs/adr/](docs/adr/) and terms in [GLOSSARY.md](GLOSSARY.md). Report vulnerabilities as described in [SECURITY.md](SECURITY.md). Maintainers: see [docs/releasing.md](docs/releasing.md).

## License

[MIT](LICENSE) © 2026 Joacim Turesson.
