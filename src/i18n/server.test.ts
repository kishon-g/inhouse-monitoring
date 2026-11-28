import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	getRequestHeaders: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
	createServerFn: (opts?: { method?: string }) => ({
		handler(fn: () => Promise<unknown>) {
			return {
				__method: opts?.method ?? "GET",
				invoke: () => fn(),
			};
		},
	}),
}));

vi.mock("@tanstack/react-start/server", () => ({
	getRequestHeaders: mocks.getRequestHeaders,
}));

import { LOCALE_COOKIE_NAME } from "#/i18n/config";
import { getLocaleFn } from "#/i18n/server";

type MockServerFn = {
	__method: string;
	invoke: () => Promise<string>;
};

const localeFn = getLocaleFn as unknown as MockServerFn;

describe("i18n server locale resolution (ADR-004)", () => {
	beforeEach(() => {
		mocks.getRequestHeaders.mockReset();
	});

	it("registers getLocaleFn as a GET server function", () => {
		expect(localeFn.__method).toBe("GET");
	});

	it("defaults to 'en' when no cookie header is present", async () => {
		mocks.getRequestHeaders.mockReturnValueOnce(new Headers());
		expect(await localeFn.invoke()).toBe("en");
	});

	it("resolves en, ta, and si from the locale cookie", async () => {
		for (const locale of ["en", "ta", "si"]) {
			mocks.getRequestHeaders.mockReturnValueOnce(
				new Headers({
					cookie: `session=abc123; ${LOCALE_COOKIE_NAME}=${locale}; theme=dark`,
				}),
			);
			expect(await localeFn.invoke()).toBe(locale);
		}
	});

	it("decodes URI-encoded locale cookie values", async () => {
		mocks.getRequestHeaders.mockReturnValueOnce(
			new Headers({
				cookie: `${LOCALE_COOKIE_NAME}=${encodeURIComponent("si")}`,
			}),
		);
		expect(await localeFn.invoke()).toBe("si");
	});

	it("falls back to 'en' when the cookie is absent or contains an unsupported locale", async () => {
		mocks.getRequestHeaders.mockReturnValueOnce(
			new Headers({ cookie: "other_cookie=value" }),
		);
		expect(await localeFn.invoke()).toBe("en");

		mocks.getRequestHeaders.mockReturnValueOnce(
			new Headers({ cookie: `${LOCALE_COOKIE_NAME}=fr` }),
		);
		expect(await localeFn.invoke()).toBe("en");

		mocks.getRequestHeaders.mockReturnValueOnce(
			new Headers({ cookie: `${LOCALE_COOKIE_NAME}=` }),
		);
		expect(await localeFn.invoke()).toBe("en");
	});
});
