# Inhouse Monitoring — ADR-013: In-App Support Request Dialog & Brevo Email Delivery

> Canonical architectural specification for the authenticated **Help → Support** modal dialog and server-side transactional email delivery to the configured `ADMINISTRATOR_EMAIL` inbox via **Brevo**.
>
> **Builds on:** `ADR-001` (TanStack Start + Zod + Vitest), `ADR-002` (Better Auth session enforcement), `ADR-003` (UI Restraint, `shadcn/ui` primitives & Mobile Responsiveness), `ADR-004` (Trilingual i18n `en`/`ta`/`si`), `ADR-005` (Dashboard Shell & Top Bar), `ADR-006` (Immutable Audit Logging).
>
> **Extends:** `ADR-005` (replaces the static `mailto:` link under Top Bar **Help → Support** with an interactive in-app Support dialog) and the plug-and-play email layer in `src/integrations/email/` & `src/server/email/`.

---

## 1. Context & Problem Statement

Currently, the top bar **Help** menu (`src/components/layout/app-topbar.tsx`) links **Support** to a hardcoded `mailto:support@inhousemonitoring.io` anchor. Relying on `mailto:` causes friction for staff using webmail or shared/locked-down workstations, loses structured categorization, and omits authenticated user context (name, email, role, app version).

Requirements driving this architecture:
1. **Top Bar Entry Point:** Clicking **Help → Support** in `AppTopbar` opens a clean `shadcn/ui` **Dialog** without navigating away from the user's current screen.
2. **Structured Support Form:** Collects a **Support Type** dropdown (including *Feature Request*, *Report a Bug*, and other practical support categories), a **Subject** (`shadcn/ui` `Input`), and a **Message** (`shadcn/ui` `Textarea` capped at **1,000 characters**), followed by **Cancel** and **Submit** actions.
3. **Brevo Inbox Delivery:** On submit, the server delivers a formatted transactional email via the existing **Brevo** email provider (`src/integrations/email/providers/brevo.ts`) directly to the administrator's inbox configured in the **`ADMINISTRATOR_EMAIL`** environment variable, with `replyTo` set to the submitting user so the administrator can respond in one click.
4. **Security & Validation:** Only authenticated users can submit support requests (`requireAuth()`). Inputs are strictly validated with Zod on both client and server, HTML-escaped before email rendering, and recorded in `audit_log`.

---

## 2. Support Categories

The **Support Type** dropdown (`shadcn/ui` `Select`) uses a typed enum (`SUPPORT_REQUEST_TYPES`) so both UI labels (localized via `ADR-004`) and server-side email subjects/tags remain consistent:

| Enum Value | English Label | Intended Use |
|---|---|---|
| `feature_request` | **Feature Request** | Suggesting new functionality or workflow improvements |
| `report_bug` | **Report a Bug** | Reporting broken UI, unexpected errors, or incorrect data behavior |
| `technical_support` | **Technical Support** | Help with exports, uploads, printing, or general system usage |
| `account_access` | **Account & Access** | Login issues, 2FA, role permissions, or profile/email updates |
| `general_inquiry` | **General Inquiry** | Operational or policy questions about Inhouse Monitoring |
| `other` | **Other** | Anything that does not fit the categories above |

- **Default Selection:** No pre-selected placeholder value (or explicit placeholder `"Select a support type"`) so users intentionally choose the right category before submitting.

---

## 3. UI & Interaction Design (`ADR-003`, `ADR-005`)

### 3.1 Top Bar Trigger (`src/components/layout/app-topbar.tsx`)
- Replace the `<a href="mailto:...">` inside the **Help** `DropdownMenu` with a `DropdownMenuItem` (`onSelect={() => setSupportOpen(true)}`) keeping the existing `Headset` icon and `t("topbar.helpSupport")` label.
- Render `<SupportDialog open={supportOpen} onOpenChange={setSupportOpen} />` alongside the top bar so it is accessible from every authenticated `/_app/*` route.

### 3.2 Support Dialog Layout (`src/features/support/components/support-dialog.tsx`)
Uses `shadcn/ui` primitives (`Dialog`, `Select`, `Input`, `Textarea`, `Button`, `Form` / `Label`) with `ADR-003` restraint (no marketing copy, clean vertical spacing, full mobile responsiveness down to `360px`):

```text
┌──────────────────────────────────────────────────────┐
│ Contact Support                                   [×]│
│ Send a message to the system administrator.          │
│                                                      │
│ Type of Support *                                    │
│ [ Select a support type...                       ▾ ] │
│                                                      │
│ Subject *                                            │
│ [ Brief summary of your request                    ] │
│                                                      │
│ Message *                                  0 / 1000  │
│ ┌──────────────────────────────────────────────────┐ │
│ │ Describe your request or issue in detail...      │ │
│ │                                                  │ │
│ │                                                  │ │
│ └──────────────────────────────────────────────────┘ │
│                                                      │
│                                [ Cancel ] [ Submit ] │
└──────────────────────────────────────────────────────┘
```

### 3.3 Form Field Specifications & Behavior
1. **Type of Support (`shadcn/ui` `Select`):**
   - Required (`z.enum(SUPPORT_REQUEST_TYPES)`).
   - Renders all 6 localized options from §2.
2. **Subject (`shadcn/ui` `Input`):**
   - Required, trimmed (`min(3)`, `max(150)`).
   - `maxLength={150}`.
3. **Message (`shadcn/ui` `Textarea`):**
   - Add the standard `shadcn/ui` `Textarea` primitive at `src/components/ui/textarea.tsx` (not yet present in the repo).
   - Required, trimmed (`min(10)`, `max(1000)`).
   - Enforce `maxLength={1000}` on the `<Textarea>` element and display a live right-aligned character counter (`{message.length} / 1000`), switching to a subtle warning/destructive text color when approaching or at the limit.
4. **Actions (`DialogFooter`):**
   - **Cancel** (`variant="outline"`): Closes the dialog and resets the form state (disabled while submission is in flight).
   - **Submit** (primary `Button`): Validates with `react-hook-form` + `zodResolver`, disables inputs while submitting, and shows a `Loader2` spinner (`Sending...`).
5. **Feedback & Reset:**
   - **On Success:** Close the dialog, reset form fields, and show a `sonner` success toast (`"Your support request has been sent."`).
   - **On Failure:** Keep the dialog open with user input intact so nothing is lost, and show a `sonner` error toast with a safe, user-friendly message.
   - **On Close / Reopen:** Reset validation errors and form fields when the dialog closes so reopening always starts clean.

---

## 4. Environment Configuration (`src/lib/env.ts` & `.env.example`)

Add `ADMINISTRATOR_EMAIL` to the validated server environment schema:

- **`src/lib/env.ts`:**
  ```ts
  ADMINISTRATOR_EMAIL: optionalEmail,
  ```
  *(Reuses the existing `optionalEmail = z.preprocess(emptyToUndefined, z.email().optional())` helper so local development or deployments that do not configure support email still boot cleanly.)*
- **`.env.example`:**
  ```env
  # Support Request Recipient (ADR-013)
  ADMINISTRATOR_EMAIL=
  ```
- **Missing Configuration Handling:** If `ADMINISTRATOR_EMAIL` is unset when a user submits the Support form, the server throws a controlled error (`"Support email is not configured. Please contact your administrator."`) and logs a clear server-side warning without exposing internal env details to the client.

---

## 5. Email Integration & Brevo Delivery

### 5.1 Extend Plug-and-Play Email Contract (`src/integrations/email/`)
To let the administrator reply directly to the user from their inbox:
1. **`src/integrations/email/types.ts`:** Add optional `replyTo?: EmailRecipient` to `SendEmailInput`:
   ```ts
   export interface SendEmailInput {
   	to: EmailRecipient[];
   	replyTo?: EmailRecipient;
   	subject: string;
   	html: string;
   	text: string;
   	tags?: string[];
   }
   ```
2. **`src/integrations/email/providers/brevo.ts`:** Pass `replyTo` to Brevo's `POST https://api.brevo.com/v3/smtp/email` payload when provided:
   ```ts
   ...(input.replyTo ? { replyTo: input.replyTo } : {}),
   ```

### 5.2 Support Email Template (`src/server/email/email.service.ts`)
Add `sendSupportRequestEmail(input, provider?)` following the existing `sendTwoFactorOtpEmail` / `sendEmailChangeOtpEmail` conventions:
- **Recipient (`to`):** `[{ email: env.ADMINISTRATOR_EMAIL }]`
- **Reply-To (`replyTo`):** `{ email: input.requesterEmail, name: input.requesterName }`
- **Subject:** `[${APP_NAME} Support] [${typeLabel}] ${sanitizedSubject}` (newlines stripped from subject to prevent header injection).
- **Tags:** `["support", input.type]`
- **HTML & Plain-Text Body:**
  - Rendered via the React Email `SupportRequestEmail` template (`src/server/email/templates/support-request.tsx`) built on the shared light/dark-compatible email primitives (`src/server/email/templates/components/email-layout.tsx`), ensuring all user-supplied strings (`subject`, `message`, `requesterName`, `requesterEmail`, `currentPath`) are automatically HTML-escaped and line breaks in `message` are preserved as `<br />`.
  - Include structured metadata for triage:
    - **Type:** Human-readable category label (English)
    - **From:** `{requesterName} <{requesterEmail}>` (Role: `{requesterRole}`)
    - **App Version:** `{APP_VERSION}`
    - **Page URL / Route (optional):** Current pathname where the user opened Support (helps reproduce bugs)
    - **Submitted At:** ISO-8601 UTC timestamp

---

## 6. Module Structure, Server Function & Audit Trail

### 6.1 File Layout
```text
src/components/ui/
└── textarea.tsx                         # New shadcn/ui Textarea primitive

src/features/support/
├── schemas.ts                           # SUPPORT_REQUEST_TYPES, supportRequestSchema (Zod)
├── server.ts                            # submitSupportRequestFn (TanStack Start createServerFn)
└── components/
    └── support-dialog.tsx               # SupportDialog modal component

src/server/email/
└── email.service.ts                     # + sendSupportRequestEmail()

src/integrations/email/
├── types.ts                             # + optional replyTo on SendEmailInput
└── providers/brevo.ts                   # + forward replyTo to Brevo API
```

### 6.2 Shared Validation Schema (`src/features/support/schemas.ts`)
```ts
import { z } from "zod";

export const SUPPORT_REQUEST_TYPES = [
	"feature_request",
	"report_bug",
	"technical_support",
	"account_access",
	"general_inquiry",
	"other",
] as const;

export type SupportRequestType = (typeof SUPPORT_REQUEST_TYPES)[number];

export const SUPPORT_SUBJECT_MAX_LENGTH = 150;
export const SUPPORT_MESSAGE_MAX_LENGTH = 1000;

export const supportRequestSchema = z.object({
	type: z.enum(SUPPORT_REQUEST_TYPES),
	subject: z
		.string()
		.trim()
		.min(3)
		.max(SUPPORT_SUBJECT_MAX_LENGTH),
	message: z
		.string()
		.trim()
		.min(10)
		.max(SUPPORT_MESSAGE_MAX_LENGTH),
	currentPath: z.string().trim().max(255).optional(),
});

export type SupportRequestInput = z.infer<typeof supportRequestSchema>;
```

### 6.3 Server Function (`src/features/support/server.ts`)
- **`submitSupportRequestFn`** (`createServerFn({ method: "POST" })`):
  1. **Authentication (`ADR-002`):** Calls `const session = await requireAuth();`. Available to all authenticated roles (`SUPER_ADMIN`, `ADMIN`, `USER`) — no extra RBAC toggle is required since any signed-in user must be able to ask for help.
  2. **Validation:** Validates input with `supportRequestSchema`.
  3. **Environment Check:** Reads `ADMINISTRATOR_EMAIL` from `getServerEnv()`. Throws a controlled error if unset.
  4. **Email Delivery:** Calls `sendSupportRequestEmail(...)` via the configured email provider (`brevo`).
  5. **Audit Logging (`ADR-006`):** Appends an immutable `audit_log` entry:
     - `action`: `"support.submitted"`
     - `resource`: `"support"`
     - `resourceId`: `result.messageId || "email"`
     - `metadata`: `{ type: data.type, subject: data.subject, messageLength: data.message.length }` *(do not duplicate the full message body in `audit_log` to keep logs compact)*.
  6. **Response:** Returns `{ success: true, messageId: result.messageId }`.

---

## 7. Internationalization (`ADR-004`)

Add localized keys with **100% parity** across `src/i18n/locales/{en,ta,si}/dashboard.json` under a `support` namespace:
- `support.title` (`"Contact Support"`)
- `support.description` (`"Send a message to the system administrator."`)
- `support.fields.typeLabel`, `support.fields.typePlaceholder`
- `support.fields.subjectLabel`, `support.fields.subjectPlaceholder`
- `support.fields.messageLabel`, `support.fields.messagePlaceholder`, `support.fields.charCount` (`"{{count}} / {{max}}"`)
- `support.types.feature_request`, `report_bug`, `technical_support`, `account_access`, `general_inquiry`, `other`
- `support.validation.typeRequired`, `subjectRequired`, `subjectTooLong`, `messageRequired`, `messageTooLong`
- `support.actions.cancel`, `support.actions.submit`, `support.actions.submitting`
- `support.toast.success`, `support.toast.error`

*(The outgoing email to `ADMINISTRATOR_EMAIL` uses standardized English labels for consistent triage, while preserving the user's exact typed subject and message in Unicode—including Sinhala and Tamil text.)*

---

## 8. Verification & Automated Testing (`Vitest`)

Implementation of `ADR-013` MUST include automated tests covering:
1. **Validation Schema (`src/features/support/schemas.test.ts`):**
   - Accepts all 6 valid `SUPPORT_REQUEST_TYPES`.
   - Rejects invalid types, blank/whitespace-only subjects or messages, subjects `> 150` chars, and messages `> 1000` chars.
2. **Email Service & Brevo Provider (`src/server/email/email.service.test.ts` / `brevo.test.ts`):**
   - `sendSupportRequestEmail` sends to `ADMINISTRATOR_EMAIL`, sets `replyTo` to the requester's `{ email, name }`, includes `["support", type]` tags, escapes HTML entities in subject/message to prevent HTML injection, and preserves line breaks.
   - `createBrevoProvider().send()` forwards `replyTo` in the Brevo JSON payload when provided and omits it when absent.
3. **Server Function (`src/features/support/server.test.ts`):**
   - Enforces `requireAuth()` (rejects unauthenticated callers).
   - Fails cleanly when `ADMINISTRATOR_EMAIL` is not configured.
   - Calls `sendSupportRequestEmail` and writes a `support.submitted` entry to `audit_log`.
4. **Environment Schema (`src/lib/env.test.ts`):**
   - Validates `ADMINISTRATOR_EMAIL` when present and rejects malformed email strings.

---

## 9. AI Agent Rules

AI coding agents implementing or extending `ADR-013` MUST:
1. Trigger the **Support Dialog** from Top Bar **Help → Support** (`src/components/layout/app-topbar.tsx`), replacing the legacy `mailto:` link while preserving `ADR-005` top bar layout and ordering.
2. Use `shadcn/ui` primitives (`Dialog`, `Select`, `Input`, `Textarea` at `src/components/ui/textarea.tsx`, `Button`) and enforce the **1,000-character** limit on the message textarea on both client (`maxLength` + live counter + Zod) and server (Zod).
3. Deliver support emails through the existing plug-and-play **Brevo** email layer (`src/integrations/email/` + `src/server/email/email.service.ts`) to `process.env.ADMINISTRATOR_EMAIL` (validated in `src/lib/env.ts`) with `replyTo` set to the authenticated requester.
4. Enforce `requireAuth()` server-side, escape all user-provided HTML in the email template, record `support.submitted` in `audit_log`, and maintain 100% trilingual key parity (`en`, `ta`, `si`).
