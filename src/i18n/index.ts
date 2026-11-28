export {
	DEFAULT_LOCALE,
	isValidLocale,
	LOCALE_COOKIE_NAME,
	LOCALE_META,
	LOCALES,
	type Locale,
} from "#/i18n/config";
export {
	getTranslator,
	I18nProvider,
	useI18n,
	useTranslations,
} from "#/i18n/provider";
export type {
	Namespace,
	TranslationKey,
	TranslationParams,
	Translator,
} from "#/i18n/types";
