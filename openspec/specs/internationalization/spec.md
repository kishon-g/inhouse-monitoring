# internationalization Specification

## Purpose
TBD - created by archiving change auth-i18n-support. Update Purpose after archive.

## Requirements

### Requirement: Multi-Locale Support with Per-Section JSON Files
The system SHALL support English (`en`), Tamil (`ta`), and Sinhala (`si`) using per-section `.json` files under `src/i18n/locales/<locale>/<section>.json`, with strict key parity across all three locales and compile-time key typing derived from `en/*.json`.

#### Scenario: Translation lookup resolves active locale with interpolation
- **WHEN** a component calls `useTranslations("auth")` while locale is `"ta"` or `"si"`
- **THEN** it returns the localized string from the matching section `.json` file and interpolates any `{{param}}` placeholders

#### Scenario: Missing key falls back safely to English
- **WHEN** a translation value is unexpectedly empty in a non-English locale
- **THEN** the lookup falls back to the corresponding English (`en`) string rather than rendering an empty label

### Requirement: SSR-Safe Locale Persistence
The system SHALL persist the user's selected locale in the `inhouse_monitoring_locale` cookie and resolve it on the server during SSR so `<html lang>` and initial rendered HTML match the selected language without hydration mismatch.

#### Scenario: User switches language and reloads the page
- **WHEN** the user selects `தமிழ்` (`ta`) or `සිංහල` (`si`) from the language switcher and reloads the page
- **THEN** the server reads `inhouse_monitoring_locale` from the request cookie, sets `<html lang>` accordingly, and renders the page in the selected language immediately

### Requirement: Top-Right Language Switcher Dropdown
The system SHALL provide a `shadcn/ui` `DropdownMenu` language switcher listing `English`, `தமிழ்`, and `සිංහල` with a visual indicator for the currently active locale.

#### Scenario: User switches locale via dropdown menu
- **WHEN** the user opens the top-right language dropdown and selects a different language
- **THEN** all visible text updates immediately without a full page reload, `<html lang>` updates, and the preference is saved to the cookie
