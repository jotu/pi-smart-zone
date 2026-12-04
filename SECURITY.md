# Security policy

Pi extensions run with the full permissions of your user account. Review this package's source (a single file, `extensions/smart-zone.ts`) before installing it. It reads Pi's context-usage estimate and renders a widget; it makes no network requests, spawns no processes, and touches no files.

## Supported versions

This is a hobby project. Security updates are not guaranteed for any version.

## Reporting a vulnerability

Please report vulnerabilities privately using GitHub's [private vulnerability reporting](https://github.com/jotu/pi-smart-zone/security/advisories/new) for this repository. If that is unavailable, use the contact options on [@jotu's GitHub profile](https://github.com/jotu). Responses are best effort and are not guaranteed.

Supply-chain concerns (compromised dependencies, workflow weaknesses, unexpected package contents) are in scope.
