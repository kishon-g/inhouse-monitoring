import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	LOCALE_COOKIE_MAX_AGE,
	LOCALE_COOKIE_NAME,
	type Locale,
} from "#/i18n/config";
import {
	getTranslator,
	I18nProvider,
	useI18n,
	useTranslations,
} from "#/i18n/provider";

describe("i18n provider and translation helpers (ADR-004)", () => {
	const originalDocument = (globalThis as { document?: unknown }).document;
	const originalWindow = (globalThis as { window?: unknown }).window;

	afterEach(() => {
		if (originalDocument === undefined) {
			delete (globalThis as { document?: unknown }).document;
		} else {
			(globalThis as { document?: unknown }).document = originalDocument;
		}
		if (originalWindow === undefined) {
			delete (globalThis as { window?: unknown }).window;
		} else {
			(globalThis as { window?: unknown }).window = originalWindow;
		}
		vi.restoreAllMocks();
	});

	describe("getTranslator", () => {
		it("resolves nested translation keys across en, ta, and si", () => {
			const tEn = getTranslator("en", "common");
			const tTa = getTranslator("ta", "common");
			const tSi = getTranslator("si", "common");

			expect(tEn("language.label")).toBe("Language");
			expect(tTa("language.label")).not.toBe("");
			expect(tTa("language.label")).not.toBe("language.label");
			expect(tSi("language.label")).not.toBe("");
			expect(tSi("language.label")).not.toBe("language.label");
		});

		it("interpolates named {{param}} placeholders and preserves unmatched placeholders", () => {
			const tAuth = getTranslator("en", "auth");

			expect(tAuth("verify2fa.resendIn", { seconds: 45 })).toBe(
				"Resend in 45s",
			);
			expect(
				tAuth("forgotPassword.otpNeutralNotice", {
					email: "admin@example.com",
				}),
			).toContain("admin@example.com");

			// Missing parameter leaves placeholder intact
			expect(tAuth("verify2fa.resendIn", {})).toBe("Resend in {{seconds}}s");
		});

		it("falls back to raw key when a key does not exist or resolves to an object branch", () => {
			const tCommon = getTranslator("ta", "common");

			expect(tCommon("nonexistent.deep.key" as never)).toBe(
				"nonexistent.deep.key",
			);
			// Object branch (not a leaf string)
			expect(tCommon("actions" as never)).toBe("actions");
		});
	});

	describe("I18nProvider, useI18n, and useTranslations", () => {
		it("throws when useI18n is called outside an I18nProvider", () => {
			function Orphan() {
				useI18n();
				return null;
			}

			expect(() => renderToStaticMarkup(<Orphan />)).toThrow(
				"useI18n must be used within an I18nProvider",
			);
		});

		it("provides active locale and translates keys via useTranslations", () => {
			function Consumer() {
				const { locale } = useI18n();
				const tAuth = useTranslations("auth");
				const tCommon = useTranslations("common");
				return (
					<div data-locale={locale}>
						<span>{tAuth("verify2fa.resendIn", { seconds: 30 })}</span>
						<span>{tCommon("nonexistent.key" as never)}</span>
					</div>
				);
			}

			const html = renderToStaticMarkup(
				<I18nProvider initialLocale="en">
					<Consumer />
				</I18nProvider>,
			);

			expect(html).toContain('data-locale="en"');
			expect(html).toContain("Resend in 30s");
			expect(html).toContain("nonexistent.key");
		});

		it("updates document.documentElement.lang and persists via window.cookieStore when available", () => {
			const cookieStoreSet = vi.fn().mockResolvedValue(undefined);
			const fakeDocument = {
				documentElement: { lang: "en" },
				cookie: "",
			};
			(globalThis as { document?: unknown }).document = fakeDocument;
			(globalThis as { window?: unknown }).window = {
				cookieStore: { set: cookieStoreSet },
			};

			let capturedSetLocale: ((next: Locale) => void) | undefined;
			function Capture() {
				const { setLocale } = useI18n();
				capturedSetLocale = setLocale;
				return null;
			}

			renderToStaticMarkup(
				<I18nProvider initialLocale="en">
					<Capture />
				</I18nProvider>,
			);

			expect(capturedSetLocale).toBeDefined();
			capturedSetLocale?.("ta");

			expect(fakeDocument.documentElement.lang).toBe("ta");
			expect(cookieStoreSet).toHaveBeenCalledWith({
				name: LOCALE_COOKIE_NAME,
				value: "ta",
				path: "/",
				expires: expect.any(Number),
				sameSite: "lax",
			});
		});

		it("falls back to document.cookie when window.cookieStore is unavailable", () => {
			const fakeDocument = {
				documentElement: { lang: "en" },
				cookie: "",
			};
			(globalThis as { document?: unknown }).document = fakeDocument;
			(globalThis as { window?: unknown }).window = {};

			let capturedSetLocale: ((next: Locale) => void) | undefined;
			function Capture() {
				const { setLocale } = useI18n();
				capturedSetLocale = setLocale;
				return null;
			}

			renderToStaticMarkup(
				<I18nProvider initialLocale="en">
					<Capture />
				</I18nProvider>,
			);

			capturedSetLocale?.("si");

			expect(fakeDocument.documentElement.lang).toBe("si");
			expect(fakeDocument.cookie).toBe(
				`${LOCALE_COOKIE_NAME}=si; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax`,
			);
		});

		it("safely handles setLocale when document is undefined (SSR/Node)", () => {
			delete (globalThis as { document?: unknown }).document;

			let capturedSetLocale: ((next: Locale) => void) | undefined;
			function Capture() {
				const { setLocale } = useI18n();
				capturedSetLocale = setLocale;
				return null;
			}

			renderToStaticMarkup(
				<I18nProvider initialLocale="en">
					<Capture />
				</I18nProvider>,
			);

			expect(() => capturedSetLocale?.("ta")).not.toThrow();
		});
	});
});
