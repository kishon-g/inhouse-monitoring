import { describe, expect, it } from "vitest";
import {
	DEFAULT_LOCALE,
	isValidLocale,
	LOCALE_COOKIE_MAX_AGE,
	LOCALE_COOKIE_NAME,
	LOCALE_META,
	LOCALES,
} from "#/i18n/config";
import * as i18nBarrel from "#/i18n/index";

describe("i18n config (ADR-004)", () => {
	it("defines en, ta, and si as supported locales with en as default", () => {
		expect(LOCALES).toEqual(["en", "ta", "si"]);
		expect(DEFAULT_LOCALE).toBe("en");
	});

	it("configures lightweight cookie persistence with 1-year max-age", () => {
		expect(LOCALE_COOKIE_NAME).toBe("inhouse_monitoring_locale");
		expect(LOCALE_COOKIE_MAX_AGE).toBe(60 * 60 * 24 * 365);
	});

	it("provides native labels for English, Tamil, and Sinhala", () => {
		expect(LOCALE_META.en).toEqual({
			code: "en",
			nativeLabel: "English",
			shortLabel: "EN",
		});
		expect(LOCALE_META.ta).toEqual({
			code: "ta",
			nativeLabel: "தமிழ்",
			shortLabel: "தமிழ்",
		});
		expect(LOCALE_META.si).toEqual({
			code: "si",
			nativeLabel: "සිංහල",
			shortLabel: "සිංහල",
		});
	});

	it("validates supported locale strings and rejects unsupported values", () => {
		expect(isValidLocale("en")).toBe(true);
		expect(isValidLocale("ta")).toBe(true);
		expect(isValidLocale("si")).toBe(true);

		for (const invalid of [
			"",
			"EN",
			"fr",
			"de",
			"en-US",
			null,
			undefined,
			123,
			{},
			["en"],
		]) {
			expect(isValidLocale(invalid)).toBe(false);
		}
	});

	it("re-exports core i18n helpers from the barrel module", () => {
		expect(i18nBarrel.LOCALES).toBe(LOCALES);
		expect(i18nBarrel.DEFAULT_LOCALE).toBe(DEFAULT_LOCALE);
		expect(i18nBarrel.LOCALE_COOKIE_NAME).toBe(LOCALE_COOKIE_NAME);
		expect(i18nBarrel.LOCALE_META).toBe(LOCALE_META);
		expect(i18nBarrel.isValidLocale).toBe(isValidLocale);
		expect(typeof i18nBarrel.I18nProvider).toBe("function");
		expect(typeof i18nBarrel.useI18n).toBe("function");
		expect(typeof i18nBarrel.useTranslations).toBe("function");
		expect(typeof i18nBarrel.getTranslator).toBe("function");
	});
});
