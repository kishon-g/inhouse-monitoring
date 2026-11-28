import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const SEMVER_TAG_PATTERN = /^v?\d+\.\d+\.\d+/;
const BARE_SEMVER_PATTERN = /^\d+\.\d+\.\d+/;

export interface ResolveAppVersionOptions {
	env?: Record<string, string | undefined>;
	execGit?: (args: string[]) => string | null;
	readPackageVersion?: () => string | null;
}

export function normalizeVersion(raw: string): string {
	const trimmed = raw.trim();
	if (BARE_SEMVER_PATTERN.test(trimmed)) {
		return `v${trimmed}`;
	}
	return trimmed;
}

function defaultExecGit(args: string[]): string | null {
	try {
		const output = execFileSync("git", args, {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
		return output || null;
	} catch {
		return null;
	}
}

function defaultReadPackageVersion(): string | null {
	try {
		const pkgPath = resolve(process.cwd(), "package.json");
		const parsed = JSON.parse(readFileSync(pkgPath, "utf8")) as {
			version?: unknown;
		};
		if (typeof parsed.version === "string" && parsed.version.trim()) {
			return parsed.version.trim();
		}
		return null;
	} catch {
		return null;
	}
}

/**
 * Resolves the application version at build/dev time.
 *
 * Resolution order:
 * 1. Explicit env var (`VITE_APP_VERSION` or `APP_VERSION`) — used by release CI (`vercel deploy --build-env`)
 * 2. Exact semver git tag on `HEAD` (`git describe --tags --exact-match HEAD`)
 * 3. Latest reachable semver git tag (`git describe --tags --abbrev=0 --match v[0-9]*`)
 * 4. Latest semver git tag in the repo (`git tag --list v[0-9]* --sort=-v:refname`) — handles squash-merged `develop`
 * 5. `package.json` `version` field (if defined)
 * 6. Vercel commit SHA (`VERCEL_GIT_COMMIT_SHA`)
 * 7. Fallback `"dev"`
 */
export function resolveAppVersion(
	options: ResolveAppVersionOptions = {},
): string {
	const env = options.env ?? process.env;
	const execGit = options.execGit ?? defaultExecGit;
	const readPackageVersion =
		options.readPackageVersion ?? defaultReadPackageVersion;

	const envVersion = env.VITE_APP_VERSION?.trim() || env.APP_VERSION?.trim();
	if (envVersion) {
		return normalizeVersion(envVersion);
	}

	const exactTag = execGit(["describe", "--tags", "--exact-match", "HEAD"]);
	if (exactTag && SEMVER_TAG_PATTERN.test(exactTag)) {
		return normalizeVersion(exactTag);
	}

	const reachableTag = execGit([
		"describe",
		"--tags",
		"--abbrev=0",
		"--match",
		"v[0-9]*",
	]);
	if (reachableTag && SEMVER_TAG_PATTERN.test(reachableTag)) {
		return normalizeVersion(reachableTag);
	}

	const allTags = execGit(["tag", "--list", "v[0-9]*", "--sort=-v:refname"]);
	const latestTag = allTags
		?.split(/\r?\n/)
		.map((tag) => tag.trim())
		.find((tag) => SEMVER_TAG_PATTERN.test(tag));
	if (latestTag) {
		return normalizeVersion(latestTag);
	}

	const pkgVersion = readPackageVersion();
	if (pkgVersion) {
		return normalizeVersion(pkgVersion);
	}

	const vercelSha = env.VERCEL_GIT_COMMIT_SHA?.trim();
	if (vercelSha) {
		return vercelSha.slice(0, 7);
	}

	return "dev";
}
