import type authEn from "#/i18n/locales/en/auth.json";
import type commonEn from "#/i18n/locales/en/common.json";
import type dashboardEn from "#/i18n/locales/en/dashboard.json";
import type employeesEn from "#/i18n/locales/en/employees.json";
import type organizationsEn from "#/i18n/locales/en/organizations.json";
import type projectsEn from "#/i18n/locales/en/projects.json";
import type settingsEn from "#/i18n/locales/en/settings.json";
import type timesheetsEn from "#/i18n/locales/en/timesheets.json";
import type trashEn from "#/i18n/locales/en/trash.json";

export interface TranslationNamespaces {
	common: typeof commonEn;
	auth: typeof authEn;
	dashboard: typeof dashboardEn;
	settings: typeof settingsEn;
	organizations: typeof organizationsEn;
	employees: typeof employeesEn;
	projects: typeof projectsEn;
	timesheets: typeof timesheetsEn;
	trash: typeof trashEn;
}

export type Namespace = keyof TranslationNamespaces;

type NestedKeyOf<T> = T extends object
	? {
			[K in keyof T & string]: T[K] extends object
				? `${K}.${NestedKeyOf<T[K]>}`
				: K;
		}[keyof T & string]
	: never;

export type TranslationKey<N extends Namespace> = NestedKeyOf<
	TranslationNamespaces[N]
>;

export type TranslationParams = Record<string, string | number>;

export type Translator<N extends Namespace> = (
	key: TranslationKey<N>,
	params?: TranslationParams,
) => string;
