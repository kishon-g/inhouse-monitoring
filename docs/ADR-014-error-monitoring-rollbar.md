# Inhouse Monitoring — ADR-014: Error Monitoring & Observability with Rollbar

> Canonical architectural specification for client-side and server-side error watching, React ErrorBoundary recovery, PII scrubbing, and operational observability using **Rollbar** (`@rollbar/react` + `rollbar`).
>
> **Builds on:** `ADR-001` (TanStack Start + Vite + React 19 + Zod + Vitest), `ADR-002` (Better Auth session context), `ADR-003` (UI Restraint, `shadcn/ui` primitives & Mobile Responsiveness), `ADR-004` (Trilingual i18n `en`/`ta`/`si`), `ADR-010` (Beneficiary PII Protection & Encryption).

---

## 1. Context & Problem Statement

As Inhouse Monitoring moves toward production deployment, unhandled client-side exceptions, React render crashes, rejected promises, and unexpected server function failures must be captured and triaged proactively rather than discovered solely through manual user reports.

Requirements driving this architecture:
1. **Selected Platform:** **Rollbar** (`@rollbar/react` and `rollbar`) is chosen as the unified error-monitoring service for both the browser bundle and server runtime.
2. **TanStack Start SSR Safety:** Because TanStack Start renders React routes on the server before hydrating in the browser, `<Provider>` must **never** attach per-request `process` uncaught-exception listeners or send client events during SSR (`typeof window === "undefined"`).
3. **Full Error Coverage (React + TanStack Router + Server):**
   - Browser uncaught exceptions and unhandled promise rejections (`captureUncaught: true`, `captureUnhandledRejections: true`).
   - React component tree crashes via `@rollbar/react`'s `<ErrorBoundary>` with a clean, localized `shadcn/ui` fallback UI (`ADR-003`, `ADR-004`).
   - TanStack Router route/loader errors via `__root.tsx`'s `errorComponent`, which reports caught route errors to Rollbar and renders the same recovery UI.
   - Server-side errors in server functions/services via a lazy singleton Rollbar Node helper (`reportServerError`).
4. **Strict PII Scrubbing (`ADR-010` Alignment):** The application processes sensitive beneficiary data (NIC numbers, phone numbers, addresses, full names) as well as auth credentials and OTP codes. Rollbar **must** scrub sensitive payload keys and disable raw input telemetry capture (`scrubTelemetryInputs: true`) so beneficiary PII and secrets never leave the browser or server in error payloads.
5. **Graceful No-Op When Unconfigured:** Local development, CI, and test environments without Rollbar tokens must boot and operate cleanly with Rollbar disabled (`enabled: false`), producing zero network noise or startup errors.

---

## 2. Environment Configuration

### 2.1 Environment Variables (`.env.example` & `src/lib/env.ts`)

| Variable | Scope | Required | Default | Purpose |
|---|---|---|---|---|
| `VITE_PUBLIC_ROLLBAR_TOKEN` | Client (Vite) | No | `undefined` | Rollbar `post_client_item` access token exposed to the browser |
| `VITE_ROLLBAR_ENVIRONMENT` | Client (Vite) | No | `import.meta.env.MODE \|\| "development"` | Deployment environment tag (`development`, `staging`, `production`) |
| `ROLLBAR_SERVER_TOKEN` | Server only | No | `undefined` | Rollbar `post_server_item` access token for server-side reporting |
| `ROLLBAR_ENVIRONMENT` | Server only | No | `NODE_ENV` | Server deployment environment tag |

- **Vite Naming Convention:** Legacy Create React App variable names (`REACT_APP_*`) are **not** used; Vite only exposes `VITE_*` variables to client code via `import.meta.env`.
- **Server Validation (`src/lib/env.ts`):** `ROLLBAR_SERVER_TOKEN` and `ROLLBAR_ENVIRONMENT` are validated as `optionalNonEmptyString` in `serverEnvSchema`, ensuring blank strings normalize to `undefined`.

---

## 3. PII Scrubbing & Security Controls (`ADR-010`)

To uphold `ADR-010` confidentiality guarantees across telemetry and error reports:

1. **Shared Scrub List (`ROLLBAR_SCRUB_FIELDS`):**
   Both client and server Rollbar configurations apply a shared `scrubFields` list covering:
   - **Authentication & Secrets:** `password`, `newPassword`, `currentPassword`, `tempPassword`, `token`, `accessToken`, `refreshToken`, `secret`, `twoFactorSecret`, `otp`, `code`, `authorization`, `cookie`, `set-cookie`, `apiKey`, `api_key`, `encryptionKey`.
   - **Beneficiary PII:** `nic`, `nicNumber`, `nationalId`, `phone`, `phoneNumber`, `mobile`, `address`, `streetAddress`, `homeAddress`, `fullName`, `beneficiaryName`, `guardianName`, `dateOfBirth`, `dob`, `bankAccount`, `accountNumber`.
2. **Telemetry Input Scrubbing:** Client configuration enables `autoInstrument: { network: true, log: true, dom: true, navigation: true, connectivity: true }` with `scrubTelemetryInputs: true` so DOM input values typed into beneficiary or auth forms are never recorded in breadcrumbs.
3. **Staff Person Context Only:** Authenticated layouts (`_app.tsx`, `_settings.tsx`) attach only the signed-in staff user's internal `id` and `email` (never beneficiary records) via `useRollbarPerson`, clearing it on unmount.

---

## 4. Module Structure

```text
src/integrations/rollbar/
├── config.ts                    # Shared scrubFields, getClientRollbarConfig(), buildServerRollbarConfig()
├── config.test.ts               # Unit tests for client/server config, SSR safety, and scrubFields
├── provider.tsx                 # <RollbarAppProvider> (Provider + ErrorBoundary) & <RollbarUserSync>
├── error-fallback.tsx           # Localized shadcn/ui fallback UI + TanStack Router errorComponent
├── server.ts                    # Singleton getServerRollbar(), reportServerError(), resetServerRollbar()
├── server.test.ts               # Unit tests for server singleton, no-op behavior, and error reporting
└── index.ts                     # Barrel exports for client-safe symbols
```

---

## 5. Client-Side Integration (`@rollbar/react`)

### 5.1 Configuration (`src/integrations/rollbar/config.ts`)
- **`getClientRollbarConfig()`:**
  - When `typeof window === "undefined"` (SSR): returns `{ enabled: false, captureUncaught: false, captureUnhandledRejections: false }`.
  - When in the browser: reads `import.meta.env.VITE_PUBLIC_ROLLBAR_TOKEN` and `import.meta.env.VITE_ROLLBAR_ENVIRONMENT || import.meta.env.MODE || "development"`.
  - Sets `enabled: Boolean(accessToken)`.
  - Attaches `payload.environment` and `payload.client.javascript.code_version = APP_VERSION` (`src/lib/app-info.ts`) for release tracking.
  - Applies `scrubFields: [...ROLLBAR_SCRUB_FIELDS]` and `scrubTelemetryInputs: true`.

### 5.2 Root Integration (`src/routes/__root.tsx`)
- Wraps the application inside `<I18nProvider>` with `<RollbarAppProvider>` so the fallback UI has access to localized translations (`ADR-004`).
- Registers `errorComponent: RouteErrorFallback` on `createRootRouteWithContext` so TanStack Router route/loader errors are also reported to Rollbar via `useRollbar().error(error)` and render the same recovery UI.

### 5.3 Authenticated Staff Context (`src/routes/_app.tsx` & `src/routes/_settings.tsx`)
- Renders `<RollbarUserSync user={user} />` inside authenticated layouts, calling `useRollbarPerson({ id: user.id, email: user.email })` so staff-facing errors are correlated with the active session without leaking beneficiary data.

### 5.4 Error Fallback UI (`src/integrations/rollbar/error-fallback.tsx`)
Uses `shadcn/ui` primitives (`Card`, `Button`) and `lucide-react` (`AlertTriangle`, `RotateCcw`, `RefreshCw`) following `ADR-003` restraint:
- Clean centered error card with localized heading, concise reassurance message, **"Try again"** (`resetError` / router `reset`), and **"Reload page"** actions.
- In development mode (`import.meta.env.DEV`), optionally displays the error message in a muted monospace block to speed up debugging; never exposes stack traces or internal details in production.

---

## 6. Server-Side Integration (`rollbar`)

### 6.1 Server Helper (`src/integrations/rollbar/server.ts`)
- Lazily initializes a single `Rollbar` Node instance via `getServerRollbar()` using `getServerEnv().ROLLBAR_SERVER_TOKEN` and `ROLLBAR_ENVIRONMENT ?? NODE_ENV`.
- When `ROLLBAR_SERVER_TOKEN` is unset, returns `null` (no-op) so server functions and Vitest suites run without external network calls.
- Exposes `reportServerError(error, context?)` for explicit reporting in catch blocks of server functions, webhooks, or background tasks (e.g., email delivery failures, storage errors, encryption anomalies) while never throwing if Rollbar itself fails.

---

## 7. Internationalization (`ADR-004`)

Add localized keys with **100% parity** across `src/i18n/locales/{en,ta,si}/common.json` under `errors.boundary`:
- `errors.boundary.title` (`"Something went wrong"`)
- `errors.boundary.description` (`"An unexpected error occurred. Our team has been notified and is looking into it."`)
- `errors.boundary.tryAgain` (`"Try again"`)
- `errors.boundary.reload` (`"Reload page"`)

---

## 8. Verification & Automated Testing (`Vitest`)

Implementation of `ADR-014` MUST include automated tests covering:
1. **Rollbar Configuration (`src/integrations/rollbar/config.test.ts`):**
   - Returns SSR-safe disabled config when `isBrowser` is `false`.
   - Enables Rollbar with `APP_VERSION`, `captureUncaught`, `captureUnhandledRejections`, `scrubTelemetryInputs: true`, and `ROLLBAR_SCRUB_FIELDS` when a browser token is present.
   - Disables Rollbar cleanly when the client token is missing or blank.
   - Builds valid server Rollbar configuration with `scrubFields` and `code_version`.
2. **Server Rollbar Helper (`src/integrations/rollbar/server.test.ts`):**
   - Returns `null` and no-ops safely when `ROLLBAR_SERVER_TOKEN` is unset.
   - Initializes a singleton instance and forwards errors + custom context when configured.
3. **Environment Schema (`src/lib/env.test.ts`):**
   - Validates optional `ROLLBAR_SERVER_TOKEN` and `ROLLBAR_ENVIRONMENT`, normalizing blank strings to `undefined`.

---

## 9. AI Agent Rules

AI coding agents implementing or extending `ADR-014` MUST:
1. Keep Rollbar client configuration SSR-safe (`enabled: false` and `captureUncaught: false` when `typeof window === "undefined"`).
2. Always include `ROLLBAR_SCRUB_FIELDS` and `scrubTelemetryInputs: true` on client Rollbar configuration so beneficiary PII (`ADR-010`) and auth secrets are never transmitted.
3. Never import `src/integrations/rollbar/server.ts` into browser/client bundles; use `@rollbar/react`'s `useRollbar()` hook on the client and `reportServerError()` on the server.
4. Maintain 100% trilingual key parity (`en`, `ta`, `si`) for all user-facing error boundary strings in `common.json`.
