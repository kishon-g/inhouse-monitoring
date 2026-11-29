import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useMemo,
	useState,
} from "react";
import {
	DEFAULT_LOCALE,
	LOCALE_COOKIE_MAX_AGE,
	LOCALE_COOKIE_NAME,
	type Locale,
} from "#/i18n/config";
import authEn from "#/i18n/locales/en/auth.json";
import commonEn from "#/i18n/locales/en/common.json";
import dashboardEn from "#/i18n/locales/en/dashboard.json";
import employeesEn from "#/i18n/locales/en/employees.json";
import organizationsEn from "#/i18n/locales/en/organizations.json";
import projectsEn from "#/i18n/locales/en/projects.json";
import settingsEn from "#/i18n/locales/en/settings.json";
import timesheetsEn from "#/i18n/locales/en/timesheets.json";
import trashEn from "#/i18n/locales/en/trash.json";
import authSi from "#/i18n/locales/si/auth.json";
import commonSi from "#/i18n/locales/si/common.json";
import dashboardSi from "#/i18n/locales/si/dashboard.json";
import employeesSi from "#/i18n/locales/si/employees.json";
import organizationsSi from "#/i18n/locales/si/organizations.json";
import projectsSi from "#/i18n/locales/si/projects.json";
import settingsSi from "#/i18n/locales/si/settings.json";
import timesheetsSi from "#/i18n/locales/si/timesheets.json";
import trashSi from "#/i18n/locales/si/trash.json";
import authTa from "#/i18n/locales/ta/auth.json";
import commonTa from "#/i18n/locales/ta/common.json";
import dashboardTa from "#/i18n/locales/ta/dashboard.json";
import employeesTa from "#/i18n/locales/ta/employees.json";
import organizationsTa from "#/i18n/locales/ta/organizations.json";
import projectsTa from "#/i18n/locales/ta/projects.json";
import settingsTa from "#/i18n/locales/ta/settings.json";
import timesheetsTa from "#/i18n/locales/ta/timesheets.json";
import trashTa from "#/i18n/locales/ta/trash.json";
import type {
	Namespace,
	TranslationKey,
	TranslationNamespaces,
	TranslationParams,
	Translator,
} from "#/i18n/types";

const MESSAGES: Record<Locale, TranslationNamespaces> = {
	en: {
		common: commonEn,
		auth: authEn,
		dashboard: dashboardEn,
		settings: settingsEn,
		organizations: organizationsEn,
		employees: employeesEn,
		projects: projectsEn,
		timesheets: timesheetsEn,
		trash: trashEn,
	},
	ta: {
		common: commonTa,
		auth: authTa,
		dashboard: dashboardTa,
		settings: settingsTa,
		organizations: organizationsTa,
		employees: employeesTa,
		projects: projectsTa,
		timesheets: timesheetsTa,
		trash: trashTa,
	},
	si: {
		common: commonSi,
		auth: authSi,
		dashboard: dashboardSi,
		settings: settingsSi,
		organizations: organizationsSi,
		employees: employeesSi,
		projects: projectsSi,
		timesheets: timesheetsSi,
		trash: trashSi,
	},
};

interface I18nContextValue {
	locale: Locale;
	setLocale: (nextLocale: Locale) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function resolvePath(source: unknown, path: string): string | undefined {
	let current: unknown = source;
	for (const segment of path.split(".")) {
		if (current && typeof current === "object" && segment in current) {
			current = (current as Record<string, unknown>)[segment];
		} else {
			return undefined;
		}
	}
	return typeof current === "string" ? current : undefined;
}

function interpolate(template: string, params?: TranslationParams): string {
	if (!params) {
		return template;
	}
	return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
		key in params ? String(params[key]) : `{{${key}}}`,
	);
}

export function I18nProvider({
	initialLocale,
	children,
}: {
	initialLocale: Locale;
	children: ReactNode;
}) {
	const [locale, setLocaleState] = useState<Locale>(initialLocale);

	const setLocale = useCallback((nextLocale: Locale) => {
		setLocaleState(nextLocale);
		if (typeof document !== "undefined") {
			document.documentElement.lang = nextLocale;
			if ("cookieStore" in window && window.cookieStore) {
				void window.cookieStore.set({
					name: LOCALE_COOKIE_NAME,
					value: nextLocale,
					path: "/",
					expires: Date.now() + LOCALE_COOKIE_MAX_AGE * 1000,
					sameSite: "lax",
				});
			} else {
				// biome-ignore lint/suspicious/noDocumentCookie: fallback for browsers without Cookie Store API
				document.cookie = `${LOCALE_COOKIE_NAME}=${encodeURIComponent(nextLocale)}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax`;
			}
		}
	}, []);

	const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);

	return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
	const context = useContext(I18nContext);
	if (!context) {
		throw new Error("useI18n must be used within an I18nProvider");
	}
	return context;
}

export function getTranslator<N extends Namespace>(
	locale: Locale,
	namespace: N,
): Translator<N> {
	return (key: TranslationKey<N>, params?: TranslationParams) => {
		const localized = resolvePath(MESSAGES[locale][namespace], key);
		if (localized && localized.length > 0) {
			return interpolate(localized, params);
		}
		const fallback = resolvePath(MESSAGES[DEFAULT_LOCALE][namespace], key);
		return interpolate(fallback ?? key, params);
	};
}

export function useTranslations<N extends Namespace>(
	namespace: N,
): Translator<N> {
	const { locale } = useI18n();

	return useCallback(
		(key: TranslationKey<N>, params?: TranslationParams) => {
			const localized = resolvePath(MESSAGES[locale][namespace], key);
			if (localized && localized.length > 0) {
				return interpolate(localized, params);
			}
			const fallback = resolvePath(MESSAGES[DEFAULT_LOCALE][namespace], key);
			return interpolate(fallback ?? key, params);
		},
		[locale, namespace],
	);
}
