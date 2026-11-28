export const LOCALES = ["en", "ta", "si"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

export const LOCALE_COOKIE_NAME = "inhouse_monitoring_locale";

export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const LOCALE_META: Record<
	Locale,
	{ code: Locale; nativeLabel: string; shortLabel: string }
> = {
	en: { code: "en", nativeLabel: "English", shortLabel: "EN" },
	ta: { code: "ta", nativeLabel: "தமிழ்", shortLabel: "தமிழ்" },
	si: { code: "si", nativeLabel: "සිංහල", shortLabel: "සිංහල" },
};

export function isValidLocale(value: unknown): value is Locale {
	return (
		typeof value === "string" && (LOCALES as readonly string[]).includes(value)
	);
}
