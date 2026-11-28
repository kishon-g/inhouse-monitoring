import { describe, expect, it } from "vitest";
import { normalizeVersion, resolveAppVersion } from "#/lib/app-version";

describe("normalizeVersion", () => {
	it("prefixes bare semver strings with v", () => {
		expect(normalizeVersion("1.3.0")).toBe("v1.3.0");
		expect(normalizeVersion(" 2.0.1-beta.1 ")).toBe("v2.0.1-beta.1");
	});

	it("preserves already v-prefixed and non-semver strings", () => {
		expect(normalizeVersion("v1.3.0")).toBe("v1.3.0");
		expect(normalizeVersion("dev")).toBe("dev");
		expect(normalizeVersion("57b711c")).toBe("57b711c");
	});
});

describe("resolveAppVersion", () => {
	it("prefers VITE_APP_VERSION over all other sources", () => {
		const version = resolveAppVersion({
			env: { VITE_APP_VERSION: "1.4.0", APP_VERSION: "v1.3.0" },
			execGit: () => "v1.2.0",
			readPackageVersion: () => "1.1.0",
		});
		expect(version).toBe("v1.4.0");
	});

	it("falls back to APP_VERSION when VITE_APP_VERSION is absent", () => {
		const version = resolveAppVersion({
			env: { APP_VERSION: "v1.3.0" },
			execGit: () => "v1.2.0",
			readPackageVersion: () => "1.1.0",
		});
		expect(version).toBe("v1.3.0");
	});

	it("uses exact semver tag on HEAD when env vars are unset", () => {
		const version = resolveAppVersion({
			env: {},
			execGit: (args) => {
				if (args[0] === "describe" && args.includes("--exact-match")) {
					return "v1.3.0";
				}
				return null;
			},
			readPackageVersion: () => null,
		});
		expect(version).toBe("v1.3.0");
	});

	it("ignores non-semver exact tags and uses latest semver tag in repo", () => {
		const version = resolveAppVersion({
			env: {},
			execGit: (args) => {
				if (args[0] === "describe" && args.includes("--exact-match")) {
					return "untagged-1fe334e65fe3c0e0b46e";
				}
				if (args[0] === "describe" && args.includes("--abbrev=0")) {
					return null;
				}
				if (args[0] === "tag") {
					return "v1.3.0\nv1.2.1\nv1.2.0";
				}
				return null;
			},
			readPackageVersion: () => null,
		});
		expect(version).toBe("v1.3.0");
	});

	it("falls back to package.json version when git is unavailable", () => {
		const version = resolveAppVersion({
			env: {},
			execGit: () => null,
			readPackageVersion: () => "1.3.0",
		});
		expect(version).toBe("v1.3.0");
	});

	it("falls back to short Vercel commit SHA when git and package version are unavailable", () => {
		const version = resolveAppVersion({
			env: { VERCEL_GIT_COMMIT_SHA: "57b711cabcdef1234567890" },
			execGit: () => null,
			readPackageVersion: () => null,
		});
		expect(version).toBe("57b711c");
	});

	it("falls back to dev when no version source is available", () => {
		const version = resolveAppVersion({
			env: {},
			execGit: () => null,
			readPackageVersion: () => null,
		});
		expect(version).toBe("dev");
	});
});
