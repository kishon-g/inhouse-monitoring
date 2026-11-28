# Inhouse Monitoring — ADR-004: Internationalization (i18n)

> Canonical internationalization and localization architecture for humans and AI coding agents working on Inhouse Monitoring.
>
> **Rule:** This document is authoritative for multi-language support. Every user-facing page and main section must support **English (`en`)**, **Tamil (`ta`)**, and **Sinhala (`si`)** using per-section `.json` translation files.

---

## 1. Supported Locales

Inhouse Monitoring supports three first-class languages:

| Code | Language | Native Label | Role |
|---|---|---|---|
| `en` | English | English | **Default & canonical key source** |
| `ta` | Tamil | தமிழ் | **Required** |
| `si` | Sinhala | සිංහල | **Required** |

- All three locales are LTR (left-to-right).
- `<html lang={locale}>` must always reflect the active locale (`en`, `ta`, or `si`).

---

## 2. Per-Page / Per-Section JSON Structure

Each page or main application section owns a dedicated `.json` translation file under `src/i18n/locales/<locale>/<section>.json`.

```text
src/i18n/
├── config.ts                  # Supported locales ("en" | "ta" | "si"), default locale, metadata
├── index.ts                   # Typed translation helpers, context/hook, cookie locale persistence
└── locales/
    ├── en/
    │   ├── common.json        # Shared global actions/labels (Save, Cancel, Delete, Sign out)
    │   ├── auth.json          # /login, /setup-2fa, /verify-2fa
    │   ├── dashboard.json     # /dashboard
    │   └── <section>.json     # One JSON file per page or main section
    ├── ta/
    │   ├── common.json
    │   ├── auth.json
    │   ├── dashboard.json
    │   └── <section>.json
    └── si/
        ├── common.json
        ├── auth.json
        ├── dashboard.json
        └── <section>.json
```

### Namespace Rules
- **One `.json` per main section/page** (e.g., `auth.json`, `dashboard.json`, `customers.json`, `orders.json`, `reports.json`, `settings.json`).
- **`common.json` is strictly for truly global primitives** (shared navigation, generic button verbs, generic error fallbacks). Do not dump page-specific strings into `common.json`.
- **Strict key parity:** Every key present in `en/<section>.json` must exist in both `ta/<section>.json` and `si/<section>.json`.
- **Flat or shallow nested JSON:** Prefer clear, semantic keys (e.g., `login.title`, `login.emailLabel`, `errors.invalidCredentials`) — never use raw English sentences as keys.

---

## 3. Architecture & SSR Requirements (TanStack Start)

### Locale Persistence & Resolution
- Store the user's selected locale in a lightweight cookie (e.g., `inhouse_monitoring_locale=en|ta|si`, `SameSite=Lax`, 1-year max-age) so **SSR and client hydration always agree** on the active language without flashing English first.
- Resolution order:
  1. `inhouse_monitoring_locale` cookie (explicit user selection)
  2. Default locale (`en`)
- Provide a clean, accessible language switcher in the app header (and auth layout) allowing instant switching between `English`, `தமிழ்`, and `සිංහල`.

### Type-Safe Translations
- Derive TypeScript translation key types directly from the canonical `en/*.json` files so invalid or missing keys fail at compile time.
- Support simple named interpolation (e.g., `"resendIn": "Resend in {{seconds}}s"`) without pulling in heavy or opaque external localization platforms.
- Fall back to `en` only as a last-resort runtime safety net if a translation value is ever empty.

### Validation & Server Error Messages
- Keep Zod validation schemas and server errors decoupled from hardcoded English strings by mapping error codes to translation keys on the UI layer.

---

## 4. Script, Typography & Responsive Layout Rules

Tamil (`தமிழ்`) and Sinhala (`සිංහල`) scripts have taller vertical metrics (vowel signs/diacritics above and below base characters) and typically produce strings **20–50% longer** than English.

1. **Font & Diacritic Safety:**
   - Ensure clean Unicode rendering for Latin, Tamil, and Sinhala scripts (e.g., system UI fonts + `Noto Sans Tamil` and `Noto Sans Sinhala` where bundled/configured).
   - Never clip Tamil or Sinhala ascenders/descenders with tight fixed heights (`h-6 overflow-hidden`) or compressed line heights.
2. **Text Expansion & Mobile Responsiveness (per `ADR-003`):**
   - Never rely on fixed pixel widths for buttons, tabs, table headers, or navigation links.
   - Layouts must remain clean and mobile-responsive across `en`, `ta`, and `si` with zero horizontal page overflow.
3. **Locale-Aware Formatting:**
   - Use standard `Intl.DateTimeFormat` and `Intl.NumberFormat` with the active locale for dates, times, numbers, and currencies.
4. **Keep Copy Minimal (per `ADR-003`):**
   - Do not write verbose helper text or taglines in JSON files — concise labels translate cleaner and preserve layout restraint across all three languages.

---

## 5. AI Agent Rules

AI coding agents working on Inhouse Monitoring MUST:

1. Read this `ADR-004-internationalization.md` before creating or modifying any user-facing page or component.
2. Never hardcode user-facing UI strings directly in `.tsx` components once the i18n module is initialized — always place them in the corresponding section `.json` files.
3. Create and update matching `.json` files for **all three locales** (`en`, `ta`, `si`) whenever adding a new page, section, or UI label — maintaining 100% key parity.
4. Keep `en/<section>.json` as the canonical typed schema and avoid duplicating page-specific copy in `common.json`.
5. Verify that Tamil and Sinhala strings do not clip vertically or break mobile layouts.