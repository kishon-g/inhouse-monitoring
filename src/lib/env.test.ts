import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getPublicAppUrl, getServerEnv, resetServerEnvCache } from "#/lib/env";

function createBaseEnv(): Record<string, string> {
	return {
		NODE_ENV: "test",
		DATABASE_URL: "postgres://user:pass@localhost:5432/testdb",
		BETTER_AUTH_SECRET: "test-secret-value",
		BETTER_AUTH_URL: "http://localhost:3000",
	};
}

describe("getServerEnv — ADMINISTRATOR_EMAIL", () => {
	const originalEnv = { ...process.env };

	beforeEach(() => {
		resetServerEnvCache();
		for (const key of Object.keys(process.env)) {
			delete process.env[key];
		}
		Object.assign(process.env, createBaseEnv());
	});

	afterEach(() => {
		resetServerEnvCache();
		for (const key of Object.keys(process.env)) {
			delete process.env[key];
		}
		Object.assign(process.env, originalEnv);
	});

	it("accepts a valid ADMINISTRATOR_EMAIL", () => {
		process.env.ADMINISTRATOR_EMAIL = "admin@example.com";
		const env = getServerEnv();
		expect(env.ADMINISTRATOR_EMAIL).toBe("admin@example.com");
	});

	it("treats omitted or blank ADMINISTRATOR_EMAIL as undefined", () => {
		expect(getServerEnv().ADMINISTRATOR_EMAIL).toBeUndefined();

		resetServerEnvCache();
		process.env.ADMINISTRATOR_EMAIL = "   ";
		expect(getServerEnv().ADMINISTRATOR_EMAIL).toBeUndefined();
	});

	it("rejects malformed ADMINISTRATOR_EMAIL values", () => {
		process.env.ADMINISTRATOR_EMAIL = "not-an-email";
		expect(() => getServerEnv()).toThrow(/ADMINISTRATOR_EMAIL/);
	});

	it("accepts optional ROLLBAR_SERVER_TOKEN and ROLLBAR_ENVIRONMENT", () => {
		expect(getServerEnv().ROLLBAR_SERVER_TOKEN).toBeUndefined();
		expect(getServerEnv().ROLLBAR_ENVIRONMENT).toBeUndefined();

		resetServerEnvCache();
		process.env.ROLLBAR_SERVER_TOKEN = "post-server-token";
		process.env.ROLLBAR_ENVIRONMENT = "production";
		const env = getServerEnv();
		expect(env.ROLLBAR_SERVER_TOKEN).toBe("post-server-token");
		expect(env.ROLLBAR_ENVIRONMENT).toBe("production");

		resetServerEnvCache();
		process.env.ROLLBAR_SERVER_TOKEN = "   ";
		process.env.ROLLBAR_ENVIRONMENT = "";
		const blankEnv = getServerEnv();
		expect(blankEnv.ROLLBAR_SERVER_TOKEN).toBeUndefined();
		expect(blankEnv.ROLLBAR_ENVIRONMENT).toBeUndefined();
	});

	it("validates EMPLOYEE_ENCRYPTION_KEYS and EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID when configured", () => {
		const validKey = Buffer.alloc(32, 7).toString("base64");
		process.env.EMPLOYEE_ENCRYPTION_KEYS = `k1:${validKey}`;
		process.env.EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID = "k1";
		const env = getServerEnv();
		expect(env.EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID).toBe("k1");

		resetServerEnvCache();
		process.env.EMPLOYEE_ENCRYPTION_KEYS = "k1:shortkey";
		process.env.EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID = "k1";
		expect(() => getServerEnv()).toThrow(/32 bytes/);

		resetServerEnvCache();
		process.env.EMPLOYEE_ENCRYPTION_KEYS = `k1:${validKey}`;
		process.env.EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID = "k2";
		expect(() => getServerEnv()).toThrow(/EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID/);
	});
});

describe("getServerEnv — ADR-002 authentication environment variables", () => {
	const originalEnv = { ...process.env };

	beforeEach(() => {
		resetServerEnvCache();
		for (const key of Object.keys(process.env)) {
			delete process.env[key];
		}
		Object.assign(process.env, createBaseEnv());
	});

	afterEach(() => {
		resetServerEnvCache();
		for (const key of Object.keys(process.env)) {
			delete process.env[key];
		}
		Object.assign(process.env, originalEnv);
	});

	it("prioritizes BETTER_AUTH_SECRET over BETTER_AUTH_API_KEY so Dash API keys never overwrite encryption secrets", () => {
		process.env.BETTER_AUTH_API_KEY = "ba_dash_api_key";
		process.env.BETTER_AUTH_SECRET = "primary-auth-secret";

		const env = getServerEnv();
		expect(env.BETTER_AUTH_SECRET).toBe("primary-auth-secret");
	});

	it("falls back to BETTER_AUTH_API_KEY when BETTER_AUTH_SECRET is omitted or blank", () => {
		process.env.BETTER_AUTH_SECRET = "   ";
		process.env.BETTER_AUTH_API_KEY = "fallback-api-key";

		const env = getServerEnv();
		expect(env.BETTER_AUTH_SECRET).toBe("fallback-api-key");
	});

	it("throws when neither BETTER_AUTH_API_KEY nor BETTER_AUTH_SECRET is configured", () => {
		delete process.env.BETTER_AUTH_API_KEY;
		delete process.env.BETTER_AUTH_SECRET;

		expect(() => getServerEnv()).toThrow(/BETTER_AUTH_API_KEY/);
	});

	it("rejects missing DATABASE_URL and invalid BETTER_AUTH_URL", () => {
		process.env.DATABASE_URL = "";
		process.env.BETTER_AUTH_URL = "not-a-valid-url";

		expect(() => getServerEnv()).toThrow(/DATABASE_URL[\s\S]*BETTER_AUTH_URL/);
	});

	it("handles optional SMTP credentials and EMAIL_PROVIDER with Gmail defaults for transactional email delivery", () => {
		const defaults = getServerEnv();
		expect(defaults.SMTP_HOST).toBe("smtp.gmail.com");
		expect(defaults.SMTP_PORT).toBe(465);
		expect(defaults.SMTP_USER).toBeUndefined();
		expect(defaults.SMTP_PASS).toBeUndefined();
		expect(defaults.EMAIL_PROVIDER).toBeUndefined();

		resetServerEnvCache();
		process.env.SMTP_HOST = "smtp.example.com";
		process.env.SMTP_PORT = "587";
		process.env.SMTP_USER = "sender@example.com";
		process.env.SMTP_PASS = "app-password-16ch";
		process.env.EMAIL_PROVIDER = "smtp";
		const configured = getServerEnv();
		expect(configured.SMTP_HOST).toBe("smtp.example.com");
		expect(configured.SMTP_PORT).toBe(587);
		expect(configured.SMTP_USER).toBe("sender@example.com");
		expect(configured.SMTP_PASS).toBe("app-password-16ch");
		expect(configured.EMAIL_PROVIDER).toBe("smtp");

		resetServerEnvCache();
		process.env.SMTP_HOST = "  ";
		process.env.SMTP_PORT = "  ";
		process.env.SMTP_USER = "  ";
		process.env.SMTP_PASS = "";
		process.env.EMAIL_PROVIDER = "  ";
		const blank = getServerEnv();
		expect(blank.SMTP_HOST).toBe("smtp.gmail.com");
		expect(blank.SMTP_PORT).toBe(465);
		expect(blank.SMTP_USER).toBeUndefined();
		expect(blank.SMTP_PASS).toBeUndefined();
		expect(blank.EMAIL_PROVIDER).toBeUndefined();
	});

	it("rejects localhost BETTER_AUTH_URL when NODE_ENV is production and allows public URLs", () => {
		process.env.NODE_ENV = "production";
		process.env.BETTER_AUTH_URL = "http://localhost:3000";
		expect(() => getServerEnv()).toThrow(
			/BETTER_AUTH_URL must not point to localhost in production/,
		);

		resetServerEnvCache();
		process.env.BETTER_AUTH_URL = "http://127.0.0.1:3000";
		expect(() => getServerEnv()).toThrow(
			/BETTER_AUTH_URL must not point to localhost in production/,
		);

		resetServerEnvCache();
		process.env.BETTER_AUTH_URL = "https://registry.example.com/";
		expect(getPublicAppUrl()).toBe("https://registry.example.com");
	});

	it("caches the parsed environment until resetServerEnvCache() is called", () => {
		const first = getServerEnv();
		process.env.BETTER_AUTH_URL = "https://changed.example.com";
		const second = getServerEnv();
		expect(second).toBe(first);

		resetServerEnvCache();
		const third = getServerEnv();
		expect(third.BETTER_AUTH_URL).toBe("https://changed.example.com");
	});

	it("throws if invoked in a browser environment (window defined)", () => {
		const originalWindow = (globalThis as { window?: unknown }).window;
		(globalThis as { window?: unknown }).window = {};
		try {
			expect(() => getServerEnv()).toThrow(/only be called on the server/i);
		} finally {
			if (originalWindow === undefined) {
				delete (globalThis as { window?: unknown }).window;
			} else {
				(globalThis as { window?: unknown }).window = originalWindow;
			}
		}
	});
});
