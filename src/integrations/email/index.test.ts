import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	ACTIVE_EMAIL_PROVIDER,
	getEmailProvider,
	resetEmailProviderCache,
} from "#/integrations/email";

const mocks = vi.hoisted(() => ({
	getServerEnv: vi.fn(),
}));

vi.mock("#/lib/env", () => ({
	getServerEnv: mocks.getServerEnv,
}));

describe("getEmailProvider", () => {
	beforeEach(() => {
		resetEmailProviderCache();
		mocks.getServerEnv.mockReturnValue({
			EMAIL_PROVIDER: undefined,
		});
	});

	afterEach(() => {
		resetEmailProviderCache();
		vi.clearAllMocks();
	});

	it("defaults to ACTIVE_EMAIL_PROVIDER (smtp) when EMAIL_PROVIDER is not set", () => {
		expect(ACTIVE_EMAIL_PROVIDER).toBe("smtp");

		const provider = getEmailProvider();
		expect(provider.name).toBe("smtp");
	});

	it("caches the resolved provider instance until resetEmailProviderCache() is called", () => {
		const first = getEmailProvider();
		const second = getEmailProvider();
		expect(second).toBe(first);

		resetEmailProviderCache();
		const third = getEmailProvider();
		expect(third).not.toBe(first);
		expect(third.name).toBe("smtp");
	});

	it("resolves a registered provider when EMAIL_PROVIDER is explicitly set", () => {
		mocks.getServerEnv.mockReturnValue({
			EMAIL_PROVIDER: "smtp",
		});

		const provider = getEmailProvider();
		expect(provider.name).toBe("smtp");
	});

	it("throws a clear error when EMAIL_PROVIDER is unsupported", () => {
		mocks.getServerEnv.mockReturnValue({
			EMAIL_PROVIDER: "unknown-provider",
		});

		expect(() => getEmailProvider()).toThrow(
			/Unsupported EMAIL_PROVIDER "unknown-provider".*smtp/,
		);
	});
});
