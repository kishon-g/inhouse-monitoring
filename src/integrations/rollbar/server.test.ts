import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	getServerRollbar,
	reportServerError,
	resetServerRollbar,
} from "#/integrations/rollbar/server";
import { resetServerEnvCache } from "#/lib/env";

const TEST_KEY = randomBytes(32).toString("base64");

function createBaseEnv(): Record<string, string> {
	return {
		NODE_ENV: "test",
		DATABASE_URL: "postgres://user:pass@localhost:5432/testdb",
		BENEFICIARY_ENCRYPTION_KEYS: `k1:${TEST_KEY}`,
		BENEFICIARY_ENCRYPTION_ACTIVE_KEY_ID: "k1",
		BETTER_AUTH_SECRET: "test-secret-value",
		BETTER_AUTH_URL: "http://localhost:3000",
	};
}

describe("server Rollbar integration", () => {
	const originalEnv = { ...process.env };

	beforeEach(() => {
		resetServerEnvCache();
		resetServerRollbar();
		for (const key of Object.keys(process.env)) {
			delete process.env[key];
		}
		Object.assign(process.env, createBaseEnv());
	});

	afterEach(() => {
		resetServerEnvCache();
		resetServerRollbar();
		for (const key of Object.keys(process.env)) {
			delete process.env[key];
		}
		Object.assign(process.env, originalEnv);
	});

	it("returns null and no-ops safely when ROLLBAR_SERVER_TOKEN is unset", () => {
		expect(getServerRollbar()).toBeNull();
		expect(() =>
			reportServerError(new Error("unconfigured test error")),
		).not.toThrow();
	});

	it("initializes a singleton Rollbar instance and forwards errors when configured", () => {
		process.env.ROLLBAR_SERVER_TOKEN = "server-post-token";
		process.env.ROLLBAR_ENVIRONMENT = "staging";

		const first = getServerRollbar();
		const second = getServerRollbar();

		expect(first).not.toBeNull();
		expect(second).toBe(first);

		const errorSpy = vi
			.spyOn(first as NonNullable<typeof first>, "error")
			.mockReturnValue({ uuid: "test-uuid" } as ReturnType<
				NonNullable<typeof first>["error"]
			>);

		const boom = new Error("Database connection failed");
		reportServerError(boom, { route: "/api/test" });

		expect(errorSpy).toHaveBeenCalledTimes(1);
		expect(errorSpy).toHaveBeenCalledWith(boom, { route: "/api/test" });

		// Normalizes non-Error values and works without custom metadata
		reportServerError("raw string failure");
		expect(errorSpy).toHaveBeenCalledTimes(2);
		expect(errorSpy.mock.calls[1]?.[0]).toBeInstanceOf(Error);
		expect((errorSpy.mock.calls[1]?.[0] as Error).message).toBe(
			"raw string failure",
		);

		// Swallows internal Rollbar SDK errors so app error handling never crashes
		errorSpy.mockImplementationOnce(() => {
			throw new Error("Rollbar transport error");
		});
		expect(() => reportServerError(new Error("original"))).not.toThrow();
	});

	it("throws if getServerRollbar is called in a browser environment (window defined)", () => {
		const originalWindow = (globalThis as { window?: unknown }).window;
		(globalThis as { window?: unknown }).window = {};
		try {
			expect(() => getServerRollbar()).toThrow(/only be called on the server/i);
		} finally {
			if (originalWindow === undefined) {
				delete (globalThis as { window?: unknown }).window;
			} else {
				(globalThis as { window?: unknown }).window = originalWindow;
			}
		}
	});
});
