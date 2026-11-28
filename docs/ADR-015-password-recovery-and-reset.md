# Inhouse Monitoring — ADR-015: Password Recovery, Self-Service Reset & Admin-Initiated Reset

> Canonical architectural specification for zero-enumeration self-service password recovery (Email OTP + 2FA TOTP/Backup Code verification), admin-initiated 24-hour reset links in Settings → All Users, rate-limiting, session revocation, and React Email template rendering.
>
> **Builds on:** `ADR-001` (TanStack Start + Vite + React 19 + Zod + Vitest), `ADR-002` (Better Auth + 2FA + Pluggable Email Delivery), `ADR-003` (UI Restraint, `shadcn/ui` primitives & Mobile Responsiveness), `ADR-004` (Trilingual i18n `en`/`ta`/`si`), `ADR-006` (Settings & User Management), `ADR-011` (RBAC Permissions Dashboard), `ADR-014` (Rollbar PII Scrubbing).

---

## 1. Context & Problem Statement

Currently, Inhouse Monitoring enforces login-only authentication (`ADR-002`) with mandatory 2FA enrollment and admin-provisioned accounts (`ADR-006`). However, once a user becomes **Active** (after changing their initial temporary password), there is no way for a `SUPER_ADMIN`, `ADMIN`, or `USER` to recover a forgotten password without deleting and recreating the account.

Requirements driving this architecture:
1. **Zero-Enumeration Self-Service Recovery (All Active Roles):** Any active `SUPER_ADMIN`, `ADMIN`, or `USER` can initiate password recovery from `/login` via **Forgot password?** without revealing whether an email address exists, its role, or its account status.
2. **True Two-Factor Recovery:** Self-service recovery verifies email inbox ownership via a 6-digit Email OTP **and**, when `twoFactorEnabled = true`, requires a second factor (**Authenticator App TOTP** or **Backup Code** — explicitly excluding Email OTP as the second factor so a compromised inbox alone cannot reset the password).
3. **Strict Daily Send Cap (Max 3 per 24 Hours):** Each account is limited to **3 recovery OTP emails per rolling 24-hour window** with a 60-second resend cooldown. Once exhausted, the user is instructed to wait 24 hours or contact an administrator.
4. **Admin-Initiated Reset Escape Hatch:** In **Settings → All Users**, authorized administrators (`SUPER_ADMIN` / `ADMIN`, subject to `canManageUser` and RBAC `users.password.reset`) can trigger **Reset password** via the 2-step `ConfirmActionDialog`, sending a **24-hour single-use password reset link** (`/reset-password?token=...`) to help locked-out users (e.g., users who hit the 24-hour OTP limit).
5. **React Email Templates over Existing Brevo Transport:** All new password recovery emails (Recovery OTP, Admin 24-Hour Reset Link, and Password Changed Security Alert) are authored with **React Email** (`@react-email/components` + `@react-email/render`, following the `resend/react-email` skill conventions) and delivered through the existing pluggable `EmailProvider` (`ADR-002`, Brevo / Console).
6. **Hard Session Invalidation & Re-Authentication:** Completing a password reset via either flow revokes all active sessions, clears `mustChangePassword` and `encryptedTempPassword`, records an immutable `audit_log` entry, and requires the user to sign in fresh on `/login` before reaching `/dashboard`.

---

## 2. User Flows

### 2.1 Self-Service Password Recovery (`/forgot-password`)

Accessible from the **Forgot password?** link beneath the password field on `/login` (rendered inside the `/_auth` layout with trilingual `LanguageSwitcher`).

```text
/login ──► "Forgot password?" ──► /forgot-password
  │
  ├─ Step 1: Enter Email
  │    • Validates email format (Zod) + IP rate limit
  │    • Server checks account (exists && status === "ACTIVE")
  │    • Enforces rolling 24-hour cap (max 3 OTP sends per user)
  │    • ZERO ENUMERATION: Always advances UI to Step 2 with neutral copy
  │      (except when the user explicitly hits Resend past the 3/24h cap
  │      or when rate-limited by IP)
  │
  ├─ Step 2: Verify Email OTP (6 digits, 10-min TTL, max 5 attempts)
  │    • Resend OTP button with 60s cooldown (max 3 sends / 24h rolling window)
  │    • If daily cap reached: shows localized notice to retry after 24 hours
  │      or contact an administrator
  │    • On valid OTP: consumes OTP; server checks user.twoFactorEnabled
  │        ├─ twoFactorEnabled === true  ──► mints 10-min recoveryChallengeToken ──► Step 3
  │        └─ twoFactorEnabled === false ──► mints 10-min passwordResetToken    ──► Step 4
  │
  ├─ Step 3: Verify Two-Step Verification (only when twoFactorEnabled === true)
  │    • Tabs: "Authenticator App (TOTP)" | "Backup Code"
  │    • Email OTP is intentionally NOT offered here (already used in Step 2)
  │    • Max 5 failed attempts per challenge token (respects account lockout)
  │    • On valid TOTP / backup code: consumes challenge token + backup code
  │      (if used) and mints 10-min single-use passwordResetToken ──► Step 4
  │
  └─ Step 4: Set New Password
       • Reuses the exact 5-point strong password policy from Settings → Security
         (min 12 chars, upper, lower, number, special, confirm match)
       • Submits { resetToken, newPassword }
       • Server updates password hash, revokes ALL sessions, clears
         mustChangePassword & encryptedTempPassword, deletes token,
         writes audit_log, sends "Password Changed" alert email
       • Redirects to /login with success toast ──► normal login (+ 2FA) ──► /dashboard
```

### 2.2 Admin-Initiated Password Reset (Settings → All Users → `/reset-password`)

Provides the administrator escape hatch when a user hits the 24-hour OTP limit or needs assisted recovery.

```text
/settings/users ──► Row Actions ("Reset password")
  │
  ├─ Eligibility & Authorization:
  │    • RBAC permission: users.password.reset (parent: users.list.view)
  │    • Role hierarchy: canManageUser(actorRole, targetRole)
  │        - SUPER_ADMIN: can reset other SUPER_ADMIN, ADMIN, USER
  │        - ADMIN: can reset USER only
  │    • Disabled on actor's own row (row.id === user.id)
  │    • Disabled on SUSPENDED rows (must reactivate first)
  │    • Allowed on ACTIVE and INACTIVE rows
  │
  ├─ Confirmation Flow:
  │    • Uses existing 2-step ConfirmActionDialog (Warning → Confirm)
  │
  ├─ Server Action:
  │    • Invalidates any previously issued unused reset link for target user
  │    • Generates 32-byte crypto-random token (base64url)
  │    • Stores SHA-256(token) in verification table with 24-hour TTL
  │    • Sends React Email template with link: {BETTER_AUTH_URL}/reset-password?token=...
  │    • Writes audit_log (action: "user.password.reset_link_sent")
  │
  └─ User Opens /reset-password?token=...
       • GET page load validates token existence/expiry WITHOUT consuming it
         (protects against Outlook Safe Links / email antivirus prefetching)
       • If missing, invalid, or expired (>24h): renders localized Empty/Alert state
         instructing the user to contact their administrator for a new link
       • If valid: renders the 5-point New Password + Confirm Password form
       • POST submission consumes token, updates password hash, revokes ALL sessions,
         clears mustChangePassword & encryptedTempPassword, writes audit_log,
         sends "Password Changed" alert email
       • Redirects to /login with success toast ──► normal login (+ 2FA) ──► /dashboard
```

---

## 3. Security & Cryptographic Controls

### 3.1 Zero-Enumeration Guarantees
- **Step 1 (`/forgot-password`):** Always returns `{ ok: true }` (unless IP rate-limited) and renders the same Step 2 OTP screen with neutral copy (*"If an eligible account exists for this email, we have sent a 6-digit verification code."*).
- **Timing & Error Uniformity:** Avoid leaking whether an email exists, is `SUSPENDED`, or has a specific role in API responses or error codes.
- **Step 2 → Step 3 Transition:** Never reveal `twoFactorEnabled` before the Email OTP has been verified on the server.

### 3.2 Token & OTP Storage (`verification` Table)
No new database tables are required—all ephemeral recovery artifacts live in the existing `verification` table (`src/db/schema.ts`) using namespaced `identifier` prefixes and SHA-256 hashes (never raw secrets):

| Artifact | `verification.identifier` | Stored `value` (JSON) | TTL | Max Attempts |
|---|---|---|---|---|
| Recovery Email OTP | `pwd-reset-otp:{userId}` | `{ otpHash, attempts }` | 10 min | 5 wrong guesses |
| Daily OTP Send Counter | `pwd-reset-daily:{userId}` | `{ timestamps: number[] }` | 24 hours | 3 sends / 24h rolling window |
| Post-OTP 2FA Challenge | `pwd-reset-2fa:{tokenHash}` | `{ userId, attempts }` | 10 min | 5 wrong guesses |
| Single-Use Reset Token (Self-Service) | `pwd-reset-token:{tokenHash}` | `{ userId, source: "self_service" }` | 10 min | 1 use (atomic delete) |
| Single-Use Reset Token (Admin Link) | `pwd-reset-token:{tokenHash}` | `{ userId, source: "admin_link", issuedBy }` | 24 hours | 1 use (atomic delete) |

- **Hashing & Comparison:** All OTPs and random 32-byte tokens are hashed with `SHA-256` and compared using `crypto.timingSafeEqual` (matching the existing email-change OTP pattern in `src/server/services/settings.service.ts`).
- **Superseding Previous Tokens:** Issuing a new OTP or admin reset link for a user deletes any previous active token of that type for that `userId` so only the latest code/link is valid.
- **Server-Trusted State Machine:** Each step emits a server-minted, hashed, single-use token required by the next step. Client-side step state is never trusted by the server.

### 3.3 2FA Verification During Recovery
- When verifying TOTP or a Backup Code in Step 3, the server decrypts the user's `two_factor.secret` / `two_factor.backup_codes` using Better Auth's configured secret (`BETTER_AUTH_SECRET`) and validates the 6-digit TOTP (30s period, ±1 window) or consumes a matching one-time backup code (updating `two_factor.backup_codes`).
- Failed Step 3 attempts increment `two_factor.failed_verification_count` and respect `two_factor.locked_until` (`accountLockout`: 10 failures → 15-minute lockout).

### 3.4 Rate Limiting & Telemetry Scrubbing (`ADR-014`)
- **IP Rate Limiting:** Protect `requestPasswordResetOtpFn`, `verifyPasswordResetOtpFn`, `verifyPasswordResetTwoFactorFn`, and `completePasswordResetFn` against brute-force and email bombing.
- **Rollbar Scrubbing:** `token`, `otp`, `code`, `newPassword`, and `password` are already in `ROLLBAR_SCRUB_FIELDS` (`ADR-014`). On `/reset-password`, read `token` into component state and replace/scrub the URL query string (`window.history.replaceState`) so the raw token does not linger in browser history, `Referer` headers, or breadcrumb URLs.

---

## 4. RBAC & Audit Logging

### 4.1 RBAC Registry Addition (`ADR-011`)
Add 1 new feature permission key to `FEATURE_PERMISSION_REGISTRY` in `src/features/permissions/registry.ts` (bringing the registry from 29 to 30 keys):

| Feature Key | Group | Parent Key | `SUPER_ADMIN` | `ADMIN` | `USER` |
|---|---|---|---|---|---|
| `users.password.reset` | `users` | `users.list.view` | `true` (locked on) | `true` (configurable) | `false` (configurable) |

### 4.2 Immutable Audit Log Events (`audit_log`)
All recovery events record non-PII, secret-free entries via `recordAuditLog()`:
- `user.password.reset_otp_sent` (`actorId: targetUserId`, `metadata: { sendsInLast24h }`)
- `user.password.reset_link_sent` (`actorId: adminUserId`, `resourceId: targetUserId`, `metadata: { targetRole, expiresInHours: 24 }`)
- `user.password.reset_completed` (`actorId: targetUserId`, `metadata: { source: "self_service" | "admin_link" }`)

---

## 5. Email Authoring with React Email

### 5.1 Tooling & Architecture
- **Authoring Skill:** Install and follow `npx skills add resend/react-email` conventions for email component layout, inline styles, and client compatibility (Gmail, Outlook, Apple Mail).
- **Packages:** `@react-email/components` and `@react-email/render` (used server-side only to produce both `html` and `text` strings via `render(<Template />)` and `render(<Template />, { plainText: true })`).
- **Transport:** Keeps the existing pluggable `EmailProvider` (`src/integrations/email/`, Brevo in production / Console in dev) untouched (`ADR-002`).

### 5.2 Templates (`src/server/email/templates/`)
All transactional templates share the reusable light/dark-compatible email primitives in `src/server/email/templates/components/email-layout.tsx` (`EmailLayout`, `EmailHeading`, `EmailText`, `EmailCode`, `EmailButton`, `EmailFallbackLink`, `EmailDetailCard`, `EmailMessageBox`) modeled after the OTP email layout with `color-scheme: light dark`, `@media (prefers-color-scheme: dark)`, and Outlook dark-mode overrides:
1. `password-reset-otp.tsx` — 6-digit verification code (via `OtpEmailLayout`), 10-minute expiry notice, security warning.
2. `admin-password-reset-link.tsx` — Primary CTA button + copyable fallback URL (`/reset-password?token=...`), explicit **24-hour expiration** notice, administrator-initiated context.
3. `password-changed-notice.tsx` — Best-effort security alert confirming the password was changed and all other devices were signed out.
4. *(Other templates using the same shared components: `two-factor-otp.tsx`, `email-change-otp.tsx`, `email-changed-notice.tsx`, `support-request.tsx`, and `user-invite.tsx`.)*

---

## 6. Localization (`ADR-004`)

All new UI copy, step headings, cooldown/cap messages, 2-step admin confirmation dialogs, RBAC matrix label/description, and validation errors will be added with 100% key parity across:
- `src/i18n/locales/{en,ta,si}/auth.json` (Forgot Password wizard, 2FA recovery step, Reset Password page, invalid/expired link states)
- `src/i18n/locales/{en,ta,si}/settings.json` (All Users "Reset password" action, 2-step confirmation dialog, toasts, and RBAC `users.password.reset` label)

---

## 7. Verification Strategy

Before merging implementation, cover with Vitest unit/service tests:
1. Zero-enumeration behavior on unknown and suspended emails.
2. Rolling 24-hour OTP send cap (allows 3 sends, blocks 4th until window rolls over).
3. OTP expiry, wrong-guess cap (5 attempts), and single-use consumption.
4. Conditional 2FA step: required when `twoFactorEnabled = true` (TOTP & backup code accepted), bypassed when `twoFactorEnabled = false`.
5. Admin reset link: RBAC (`users.password.reset`), `canManageUser` hierarchy, self-row & suspended-row rejection, 24-hour expiry, superseding previous link, GET-does-not-consume, and POST single-use consumption.
6. Password completion: 5-point policy validation, session revocation, clearing `mustChangePassword` & `encryptedTempPassword`, audit log entries, and React Email HTML/text rendering.
