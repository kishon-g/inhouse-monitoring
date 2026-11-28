import { describe, expect, it } from "vitest";
import {
	buildClientRollbarConfig,
	buildServerRollbarConfig,
	getClientRollbarConfig,
	ROLLBAR_SCRUB_FIELDS,
} from "#/integrations/rollbar/config";
import { APP_VERSION } from "#/lib/app-info";

describe("buildClientRollbarConfig", () => {
	it("disables Rollbar and uncaught listeners during SSR (non-browser)", () => {
		const config = buildClientRollbarConfig({
			accessToken: "client-token-123",
			environment: "production",
			isBrowser: false,
		});

		expect(config.enabled).toBe(false);
		expect(config.captureUncaught).toBe(false);
		expect(config.captureUnhandledRejections).toBe(false);
		expect(config.accessToken).toBeUndefined();
	});

	it("enables Rollbar in the browser with PII scrubbing and code version when token is set", () => {
		const config = buildClientRollbarConfig({
			accessToken: "  client-token-123  ",
			environment: "production",
			isBrowser: true,
		});

		expect(config.enabled).toBe(true);
		expect(config.accessToken).toBe("client-token-123");
		expect(config.environment).toBe("production");
		expect(config.captureUncaught).toBe(true);
		expect(config.captureUnhandledRejections).toBe(true);
		expect(config.ignoreBrowserExtensions).toBe(true);
		expect(config.scrubTelemetryInputs).toBe(true);
		expect(config.scrubFields).toEqual([...ROLLBAR_SCRUB_FIELDS]);
		expect(config.scrubFields).toContain("password");
		expect(config.scrubFields).toContain("nic");
		expect(config.scrubFields).toContain("phoneNumber");
		expect(config.payload?.client?.javascript?.code_version).toBe(APP_VERSION);
	});

	it("disables Rollbar gracefully in the browser when token is missing or blank", () => {
		const missing = buildClientRollbarConfig({
			accessToken: undefined,
			environment: "development",
			isBrowser: true,
		});
		expect(missing.enabled).toBe(false);
		expect(missing.accessToken).toBeUndefined();
		expect(missing.captureUncaught).toBe(false);
		expect(missing.captureUnhandledRejections).toBe(false);

		const blank = buildClientRollbarConfig({
			accessToken: "   ",
			environment: "development",
			isBrowser: true,
		});
		expect(blank.enabled).toBe(false);
		expect(blank.accessToken).toBeUndefined();
	});
});

describe("buildServerRollbarConfig", () => {
	it("enables server Rollbar with scrubFields and APP_VERSION when token is set", () => {
		const config = buildServerRollbarConfig({
			accessToken: "server-token-456",
			environment: "production",
		});

		expect(config.enabled).toBe(true);
		expect(config.accessToken).toBe("server-token-456");
		expect(config.environment).toBe("production");
		expect(config.codeVersion).toBe(APP_VERSION);
		expect(config.scrubFields).toEqual([...ROLLBAR_SCRUB_FIELDS]);
	});

	it("disables server Rollbar when token is omitted", () => {
		const config = buildServerRollbarConfig({
			accessToken: "",
			environment: "test",
		});

		expect(config.enabled).toBe(false);
		expect(config.accessToken).toBeUndefined();
	});

	it("getClientRollbarConfig returns SSR-safe disabled config when window is undefined", () => {
		const config = getClientRollbarConfig();
		expect(config.enabled).toBe(false);
		expect(config.captureUncaught).toBe(false);
		expect(config.captureUnhandledRejections).toBe(false);
	});
});
