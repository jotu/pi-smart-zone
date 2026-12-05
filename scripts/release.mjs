#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

function fail(message) {
	throw new Error(message);
}

function run(command, args, { quiet = false } = {}) {
	const result = spawnSync(command, args, {
		encoding: "utf8",
		stdio: quiet ? "pipe" : ["ignore", "pipe", "pipe"]
	});
	if (result.error || result.status !== 0) {
		fail(
			`${command} ${args.join(" ")} failed: ${result.error?.message ?? result.stderr.trim()}`
		);
	}
	if (!quiet && result.stdout) process.stdout.write(result.stdout);
	if (!quiet && result.stderr) process.stderr.write(result.stderr);
	return result.stdout.trim();
}

function git(...args) {
	return run("git", args, { quiet: true });
}

function version(value) {
	if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value))
		fail(`Invalid version: ${value}`);
	const parts = value.split(".").map(Number);
	if (parts.some((part) => !Number.isSafeInteger(part)))
		fail(`Version is too large: ${value}`);
	return parts;
}

function compare(a, b) {
	for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
	return 0;
}

function readVersions() {
	const pkg = JSON.parse(readFileSync("package.json", "utf8"));
	const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
	version(pkg.version);
	if (
		lock.version !== pkg.version ||
		lock.packages?.[""]?.version !== pkg.version
	) {
		fail("package.json and package-lock.json versions do not match.");
	}
	return { pkg, lock };
}

function originRepository() {
	const configured = git("config", "--get-all", "remote.origin.url").split(
		"\n"
	);
	const fetch = git("remote", "get-url", "--all", "origin").split("\n");
	const push = git("remote", "get-url", "--push", "--all", "origin").split(
		"\n"
	);
	if (
		configured.length !== 1 ||
		fetch.length !== 1 ||
		push.length !== 1 ||
		fetch[0] !== push[0]
	) {
		fail("origin must have one matching fetch and push destination.");
	}
	const match = configured[0].match(
		/^(?:https:\/\/github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/
	);
	if (!match) fail("origin must use a supported github.com repository URL.");
	return match[1];
}

function checkMain() {
	if (git("rev-parse", "--show-toplevel") !== process.cwd())
		fail("Run this task from the repository root.");
	if (git("branch", "--show-current") !== "main")
		fail("Check out main before running this task.");
	if (git("status", "--porcelain"))
		fail("The worktree is not clean. Commit or stash changes first.");
	run("git", ["fetch", "--tags", "origin"]);
	const head = git("rev-parse", "HEAD");
	const remoteMain = git(
		"ls-remote",
		"--heads",
		"origin",
		"refs/heads/main"
	).split("\t")[0];
	if (
		head !== git("rev-parse", "refs/remotes/origin/main") ||
		head !== remoteMain
	) {
		fail(
			"main must match origin/main exactly. Synchronize it before continuing."
		);
	}
	return head;
}

function remoteVersions() {
	const refs = git("ls-remote", "--tags", "--refs", "origin");
	return refs
		.split("\n")
		.filter(Boolean)
		.map((line) => line.split("\t")[1]?.replace(/^refs\/tags\//, ""))
		.filter((tag) => /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag))
		.map((tag) => ({ tag, parts: version(tag.slice(1)) }))
		.sort((a, b) => compare(b.parts, a.parts));
}

function nextVersion(current, tags, bump) {
	if (!tags.length) {
		if (current !== "0.0.0")
			fail(
				"No version tag exists, but package.json is not at 0.0.0. Resolve the version mismatch first."
			);
		return "0.1.0";
	}
	if (current !== tags[0].tag.slice(1))
		fail(
			`package.json version ${current} does not match latest remote tag ${tags[0].tag}.`
		);
	const [major, minor, patch] = version(current);
	const next =
		bump === "major"
			? [major + 1, 0, 0]
			: bump === "minor"
				? [major, minor + 1, 0]
				: [major, minor, patch + 1];
	const result = next.join(".");
	version(result);
	return result;
}

function prepare(bump) {
	if (!["major", "minor", "patch"].includes(bump))
		fail("Usage: mise run release:prepare <major|minor|patch>");
	const repository = originRepository();
	const checkedHead = checkMain();
	const { pkg, lock } = readVersions();
	const tags = remoteVersions();
	const next = nextVersion(pkg.version, tags, bump);
	const branch = `release/v${next}`;
	if (
		git("branch", "--list", branch) ||
		git("ls-remote", "--heads", "origin", `refs/heads/${branch}`)
	) {
		fail(
			`Release branch ${branch} already exists. Finish or resolve the existing release first.`
		);
	}
	if (git("tag", "--list", `v${next}`))
		fail(`Local tag v${next} already exists. Resolve it before continuing.`);
	run("gh", ["auth", "status"]);
	run("mise", ["run", "check"]);
	if (originRepository() !== repository || checkMain() !== checkedHead)
		fail("origin or main changed while checks were running. Retry.");
	if (nextVersion(readVersions().pkg.version, remoteVersions(), bump) !== next)
		fail("The latest release changed while checks were running. Retry.");
	run("git", ["push", "--dry-run", "origin", `HEAD:refs/heads/${branch}`]);
	console.log(
		`Preparing ${branch} from ${git("rev-parse", "--short", "HEAD")}.`
	);
	run("git", ["switch", "-c", branch]);
	try {
		if (git("rev-parse", "HEAD") !== checkedHead)
			fail(
				"main changed after checks. Inspect the new branch before retrying."
			);
		pkg.version = next;
		lock.version = next;
		lock.packages[""].version = next;
		writeFileSync("package.json", `${JSON.stringify(pkg, null, "\t")}\n`);
		writeFileSync("package-lock.json", `${JSON.stringify(lock, null, "\t")}\n`);
		run("mise", ["run", "check"]);
		run("git", ["add", "package.json", "package-lock.json"]);
		run("git", ["commit", "-m", `chore: prepare v${next}`]);
		run("git", ["push", "-u", "origin", branch]);
		run("gh", [
			"pr",
			"create",
			"--repo",
			repository,
			"--base",
			"main",
			"--head",
			branch,
			"--title",
			`chore: prepare v${next}`,
			"--body",
			`Prepare version ${next}. After merging, run mise run release:tag on main.`
		]);
	} catch (error) {
		fail(
			`${error.message}\nThe release branch ${branch} may contain local changes or have been pushed. Inspect it before retrying; no cleanup was performed.`
		);
	}
}

function tag() {
	const repository = originRepository();
	const checkedHead = checkMain();
	const { pkg } = readVersions();
	const current = version(pkg.version);
	const tags = remoteVersions();
	if (pkg.version === "0.0.0")
		fail("Prepare and merge a release PR before tagging.");
	if (tags.length && compare(current, tags[0].parts) <= 0)
		fail(`Version ${pkg.version} is not newer than remote tag ${tags[0].tag}.`);
	if (!tags.length && pkg.version !== "0.1.0")
		fail("The first release must be 0.1.0.");
	const name = `v${pkg.version}`;
	if (git("tag", "--list", name))
		fail(`Local tag ${name} already exists. Inspect it before retrying.`);
	run("mise", ["run", "check"]);
	if (originRepository() !== repository || checkMain() !== checkedHead)
		fail("origin or main changed while checks were running. Retry.");
	if (
		readVersions().pkg.version !== pkg.version ||
		remoteVersions().some((entry) => compare(current, entry.parts) <= 0)
	) {
		fail("The release state changed while checks were running. Retry.");
	}
	run("git", [
		"push",
		"--dry-run",
		"origin",
		`${checkedHead}:refs/tags/${name}`
	]);
	console.log(`Tagging ${checkedHead} as ${name}.`);
	run("git", ["tag", "-a", name, checkedHead, "-m", `Release ${name}`]);
	try {
		if (originRepository() !== repository || checkMain() !== checkedHead)
			fail("origin or main changed before the tag push.");
		run("git", ["push", "origin", `refs/tags/${name}`]);
	} catch (error) {
		fail(
			`${error.message}\nLocal tag ${name} was created; its remote status may be unknown. Inspect the tag and origin before retrying with git push origin refs/tags/${name}.`
		);
	}
}

try {
	const [action, ...args] = process.argv.slice(2);
	if (action === "prepare" && args.length === 1) prepare(args[0]);
	else if (action === "tag" && args.length === 0) tag();
	else fail("Usage: release.mjs prepare <major|minor|patch> | tag");
} catch (error) {
	console.error(`Release stopped: ${error.message}`);
	process.exitCode = 1;
}
