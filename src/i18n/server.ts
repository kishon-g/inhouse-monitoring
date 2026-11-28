import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import {
	DEFAULT_LOCALE,
	isValidLocale,
	LOCALE_COOKIE_NAME,
	type Locale,
} from "#/i18n/config";

function parseLocaleFromCookieHeader(cookieHeader: string | null): Locale {
	if (!cookieHeader) {
		return DEFAULT_LOCALE;
	}

	for (const part of cookieHeader.split(";")) {
		const [rawKey, ...rawValueParts] = part.trim().split("=");
		if (rawKey === LOCALE_COOKIE_NAME) {
			const value = decodeURIComponent(rawValueParts.join("="));
			if (isValidLocale(value)) {
				return value;
			}
		}
	}

	return DEFAULT_LOCALE;
}

export const getLocaleFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<Locale> => {
		const headers = getRequestHeaders();
		return parseLocaleFromCookieHeader(headers.get("cookie"));
	},
);
