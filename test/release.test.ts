import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync
} from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

const script = resolve("scripts/release.mjs");

function fixture() {
	const root = mkdtempSync(resolve("node_modules/.release-test-"));
	const repo = resolve(root, "repo");
	const remote = resolve(root, "remote.git");
	const bin = resolve(root, "bin");
	mkdirSync(repo);
	mkdirSync(bin);
	for (const name of ["mise", "gh"]) {
		const file = resolve(bin, name);
		writeFileSync(
			file,
			`#!/bin/sh\nif [ "$FAIL_${name.toUpperCase()}" = 1 ]; then echo simulated failure >&2; exit 1; fi\n${name === "mise" ? 'if [ "$ADVANCE_MAIN" = 1 ]; then git commit --allow-empty -m concurrent && git push origin main; fi\n' : ""}`
		);
		chmodSync(file, 0o755);
	}
	const env = {
		...Object.fromEntries(
			Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))
		),
		PATH: `${bin}:${process.env.PATH}`,
		GIT_CONFIG_GLOBAL: "/dev/null",
		GIT_CONFIG_NOSYSTEM: "1",
		GIT_AUTHOR_NAME: "Test",
		GIT_AUTHOR_EMAIL: "test@example.invalid",
		GIT_COMMITTER_NAME: "Test",
		GIT_COMMITTER_EMAIL: "test@example.invalid"
	};
	function exec(
		command: string,
		args: string[],
		extra: Record<string, string> = {}
	) {
		return spawnSync(command, args, {
			cwd: repo,
			env: { ...env, ...extra },
			encoding: "utf8"
		});
	}
	function git(...args: string[]) {
		const result = exec("git", args);
		assert.equal(result.status, 0, result.stderr);
		return result.stdout.trim();
	}
	function release(...args: string[]) {
		return exec(process.execPath, [script, ...args]);
	}
	git("init", "--bare", remote);
	git("init", "-b", "main");
	git(
		"config",
		`url.file://${remote}.insteadOf`,
		"https://github.com/jotu/pi-smart-zone.git"
	);
	git("remote", "add", "origin", "https://github.com/jotu/pi-smart-zone.git");
	writeFileSync(
		resolve(repo, "package.json"),
		`${JSON.stringify({ version: "0.0.0" }, null, "\t")}\n`
	);
	writeFileSync(
		resolve(repo, "package-lock.json"),
		`${JSON.stringify({ version: "0.0.0", packages: { "": { version: "0.0.0" } } }, null, "\t")}\n`
	);
	writeFileSync(
		resolve(repo, "CHANGELOG.md"),
		"# Changelog\n\n## [0.0.0] - Unreleased\n\nBaseline.\n"
	);
	git("add", ".");
	git("commit", "-m", "initial");
	git("push", "-u", "origin", "main");
	return {
		repo,
		git,
		release,
		exec,
		cleanup: () => rmSync(root, { recursive: true, force: true })
	};
}

test("fixture ignores Git hook repository variables", () => {
	const previous = process.env.GIT_DIR;
	process.env.GIT_DIR = resolve(".git");
	try {
		const f = fixture();
		try {
			assert.equal(f.git("branch", "--show-current"), "main");
		} finally {
			f.cleanup();
		}
	} finally {
		if (previous === undefined) delete process.env.GIT_DIR;
		else process.env.GIT_DIR = previous;
	}
});

test("refuses a different push destination", () => {
	const f = fixture();
	try {
		f.git(
			"remote",
			"set-url",
			"--push",
			"origin",
			"https://github.com/other/other.git"
		);
		const result = f.release("prepare", "patch", "--notes", "- Note");
		assert.notEqual(result.status, 0);
		assert.match(result.stderr, /matching fetch and push destination/);
		assert.equal(f.git("branch", "--show-current"), "main");
	} finally {
		f.cleanup();
	}
});

test("refuses to proceed when main advances during checks", () => {
	const f = fixture();
	try {
		const result = f.exec(
			process.execPath,
			[script, "prepare", "patch", "--notes", "- Note"],
			{
				ADVANCE_MAIN: "1"
			}
		);
		assert.notEqual(result.status, 0);
		assert.match(result.stderr, /main changed while checks were running/);
		assert.equal(f.git("branch", "--show-current"), "main");
		assert.equal(f.git("branch", "--list", "release/*"), "");
	} finally {
		f.cleanup();
	}
});

test("prepares, merges and tags the first release, then calculates the next version", () => {
	const f = fixture();
	try {
		let result = f.release(
			"prepare",
			"patch",
			"--notes",
			"### Features\n\n- Initial widget"
		);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(f.git("branch", "--show-current"), "release/v0.1.0");
		assert.equal(
			JSON.parse(readFileSync(resolve(f.repo, "package.json"), "utf8")).version,
			"0.1.0"
		);
		assert.equal(
			JSON.parse(readFileSync(resolve(f.repo, "package-lock.json"), "utf8"))
				.packages[""].version,
			"0.1.0"
		);
		const changelog = resolve(f.repo, "CHANGELOG.md");
		assert.match(
			readFileSync(changelog, "utf8"),
			/## \[0\.1\.0\]\n\n### Features\n\n- Initial widget/
		);
		writeFileSync(
			changelog,
			readFileSync(changelog, "utf8").replace(
				"Initial widget",
				"Reviewed widget"
			)
		);
		f.git("add", "CHANGELOG.md");
		f.git("commit", "-m", "chore: review release notes");
		f.git("switch", "main");
		f.git("merge", "--ff-only", "release/v0.1.0");
		f.git("push", "origin", "main");
		result = f.release("tag");
		assert.equal(result.status, 0, result.stderr);
		assert.match(
			f.git("ls-remote", "--tags", "--refs", "origin"),
			/refs\/tags\/v0\.1\.0/
		);
		assert.equal(f.git("cat-file", "-t", "v0.1.0"), "tag");
		assert.match(
			f.git("tag", "--list", "--format=%(contents)", "v0.1.0"),
			/Release v0\.1\.0\n\n### Features\n\n- Reviewed widget/
		);
		result = f.release("prepare", "minor", "--notes", "- Next feature");
		assert.equal(result.status, 0, result.stderr);
		assert.equal(f.git("branch", "--show-current"), "release/v0.2.0");
	} finally {
		f.cleanup();
	}
});

test("signed release tags have a detectable signature after the notes", () => {
	const f = fixture();
	try {
		const signer = resolve(f.repo, "../bin/fake-gpg");
		// A fake signer lets Git exercise signature parsing without a real key.
		writeFileSync(
			signer,
			`#!/bin/sh
while IFS= read -r line; do :; done
printf '[GNUPG:] SIG_CREATED D 1 10 00 0 test\\n' >&2
printf '%s\\n' '-----BEGIN PGP SIGNATURE-----' '' 'ZmFrZQ==' '=AAAA' '-----END PGP SIGNATURE-----'
`
		);
		chmodSync(signer, 0o755);
		f.git("config", "gpg.program", signer);
		f.git("config", "tag.gpgSign", "true");
		f.git("config", "user.signingkey", "test");
		assert.equal(f.release("prepare", "patch", "--notes", "- Note").status, 0);
		f.git("switch", "main");
		f.git("merge", "--ff-only", "release/v0.1.0");
		f.git("push", "origin", "main");
		const tagged = f.release("tag");
		assert.equal(tagged.status, 0, tagged.stderr);
		assert.match(
			f.git(
				"for-each-ref",
				"--format=%(contents:signature)",
				"refs/tags/v0.1.0"
			),
			/^-----BEGIN PGP SIGNATURE-----/
		);
		assert.equal(
			f.git("for-each-ref", "--format=%(contents:body)", "refs/tags/v0.1.0"),
			"- Note"
		);
		assert.match(
			f.git("cat-file", "-p", "v0.1.0"),
			/- Note\n-----BEGIN PGP SIGNATURE-----/
		);
	} finally {
		f.cleanup();
	}
});

test("validates text outside comments without joining lines and preserves the original notes", () => {
	const f = fixture();
	try {
		assert.match(
			f.release("prepare", "patch", "--notes", "<!-- hidden -->").stderr,
			/meaningful text/
		);
		assert.match(
			f.release(
				"prepare",
				"patch",
				"--notes",
				"### Heading\n<!-- hidden\ncomment -->"
			).stderr,
			/meaningful text/
		);
		const notes = "### Heading<!-- hidden\n-->Visible change";
		const result = f.release("prepare", "patch", "--notes", notes);
		assert.equal(result.status, 0, result.stderr);
		assert.ok(
			readFileSync(resolve(f.repo, "CHANGELOG.md"), "utf8").includes(notes)
		);
		f.git("switch", "main");
		f.git("merge", "--ff-only", "release/v0.1.0");
		f.git("push", "origin", "main");
		const tagged = f.release("tag");
		assert.equal(tagged.status, 0, tagged.stderr);
		assert.ok(
			f.git("tag", "--list", "--format=%(contents)", "v0.1.0").includes(notes)
		);
	} finally {
		f.cleanup();
	}
});

test("stops on invalid input, dirty worktrees and failed checks without creating a branch", () => {
	const f = fixture();
	try {
		assert.match(
			f.release("prepare", "invalid", "--notes", "- Note").stderr,
			/Usage/
		);
		assert.match(f.release("prepare", "patch").stderr, /notes/i);
		assert.match(
			f.release("prepare", "patch", "--notes", "   ").stderr,
			/notes/i
		);
		assert.match(
			f.release("prepare", "patch", "--notes", "## [0.2.0]\nwrong").stderr,
			/notes/i
		);
		writeFileSync(resolve(f.repo, "dirty"), "change");
		assert.match(
			f.release("prepare", "patch", "--notes", "- Note").stderr,
			/not clean/
		);
		rmSync(resolve(f.repo, "dirty"));
		const failed = f.exec(
			process.execPath,
			[script, "prepare", "patch", "--notes", "- Note"],
			{
				FAIL_MISE: "1"
			}
		);
		assert.notEqual(failed.status, 0);
		assert.match(failed.stderr, /simulated failure/);
		assert.equal(f.git("branch", "--show-current"), "main");
		assert.equal(f.git("branch", "--list", "release/*"), "");
	} finally {
		f.cleanup();
	}
});

test("refuses to tag without one non-empty version entry in the merged changelog", () => {
	const f = fixture();
	try {
		assert.equal(
			f.release("prepare", "patch", "--notes", "- Initial widget").status,
			0
		);
		const changelog = resolve(f.repo, "CHANGELOG.md");
		writeFileSync(changelog, "# Changelog\n\n## [0.1.0]\n\n");
		f.git("add", "CHANGELOG.md");
		f.git("commit", "-m", "chore: remove release notes");
		f.git("switch", "main");
		f.git("merge", "--ff-only", "release/v0.1.0");
		f.git("push", "origin", "main");
		assert.match(f.release("tag").stderr, /notes/i);
		assert.equal(f.git("tag", "--list", "v0.1.0"), "");
		writeFileSync(changelog, "# Changelog\n\n## [0.0.0]\n\n- Old\n");
		f.git("add", "CHANGELOG.md");
		f.git("commit", "-m", "chore: remove version entry");
		f.git("push", "origin", "main");
		assert.match(f.release("tag").stderr, /one entry/i);
		assert.equal(f.git("tag", "--list", "v0.1.0"), "");
		writeFileSync(
			changelog,
			"# Changelog\n\n## [0.1.0]\n\n- One\n\n## Features\n\n- Two\n"
		);
		f.git("add", "CHANGELOG.md");
		f.git("commit", "-m", "chore: add invalid heading");
		f.git("push", "origin", "main");
		assert.match(f.release("tag").stderr, /level-two heading/i);
		assert.equal(f.git("tag", "--list", "v0.1.0"), "");
		writeFileSync(
			changelog,
			"# Changelog\n\n## [0.1.0]\n\n- One\n\n## [0.1.0]\n\n- Two\n"
		);
		f.git("add", "CHANGELOG.md");
		f.git("commit", "-m", "chore: duplicate release notes");
		f.git("push", "origin", "main");
		assert.match(f.release("tag").stderr, /one|duplicate/i);
		assert.equal(f.git("tag", "--list", "v0.1.0"), "");
	} finally {
		f.cleanup();
	}
});

test("refuses to tag before the version PR or tag the same release twice", () => {
	const f = fixture();
	try {
		assert.match(f.release("tag").stderr, /Prepare and merge/);
		assert.equal(
			f.release("prepare", "patch", "--notes", "- Initial widget").status,
			0
		);
		f.git("switch", "main");
		f.git("merge", "--ff-only", "release/v0.1.0");
		writeFileSync(resolve(f.repo, "extra"), "extra");
		f.git("add", "extra");
		f.git("commit", "-m", "later change");
		f.git("push", "origin", "main");
		assert.equal(f.release("tag").status, 0);
		assert.equal(f.git("rev-parse", "v0.1.0^{}"), f.git("rev-parse", "HEAD"));
		assert.match(f.release("tag").stderr, /not newer/);
	} finally {
		f.cleanup();
	}
});
