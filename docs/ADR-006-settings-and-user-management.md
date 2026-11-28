# Inhouse Monitoring — ADR-006: Application Settings & User Management Hierarchy

> Canonical specification for the `/settings` experience, hierarchical settings navigation, profile & session security, role-based user provisioning, audit logging, and Danger Zone self-deactivation/deletion.
>
> **Supersedes (partially):** `docs/ADR-002-authentication.md` Section 2 (Fixed Two-Account Model). Inhouse Monitoring evolves from a 2-account model (`SUPER_ADMIN`, `ADMIN`) to a **3-tier role hierarchy (`SUPER_ADMIN`, `ADMIN`, `USER`)** with internal role-gated user creation. Public self-registration (`/sign-up`) remains **strictly disabled**.

---

## 1. Entry Point & Shell Architecture

- **Entry Point:** The **User Avatar** dropdown in the dashboard Top Bar (`AppTopbar`) includes a **Settings** item that navigates to `/settings` (defaulting to `/settings/profile`), replacing the dashboard view.
- **Shared Top Bar:** `/settings/*` keeps the exact same **Top Bar** (`AppTopbar` from `ADR-005`) for uninterrupted search, help, language switching, theme toggling, and avatar access.
- **Dedicated Settings Sidebar:** Replaces the main dashboard sidebar with a settings-specific sidebar that supports **top-level sections and nested sub-options**, plus a clean **Back to Dashboard** link (`/dashboard`).
- **Inner Sectioned Layout (`SectionedSettingsLayout`):** Multi-section settings pages (`/settings/profile`, `/settings/security`, `/settings/users`, `/settings/access-control`, `/settings/danger-zone`) use a non-collapsible inner mini-sidebar paired with a full-height vertical divider and single-open, non-collapsible `shadcn/ui` `Accordion` sections (`type="single"`, `collapsible={false}`). By default (`containScroll = true`), only the content area scrolls while the page title and inner section sidebar remain fixed (matching the Add Beneficiary form and Audit Logs table/pagination scroll container).
- **Mobile Responsiveness (per `ADR-003`):** On viewports `< md`, the Settings Sidebar collapses into a slide-over `shadcn/ui` `Sheet` triggered from the Top Bar's left menu button and closes automatically after selection.

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Top Bar (Same as Dashboard — ADR-005)                                   │
│ [≡] Inhouse Monitoring v0.1.0        [ Search... ]   [?] [Lang] [Theme] [User] │
├────────────────────┬────────────────────────────────────────────────────┤
│ Settings Sidebar   │ Settings Content Area (SectionedSettingsLayout)    │
│ ← Dashboard        │                                                    │
│                    │  Inner mini-sidebar | Single-open Accordions       │
│ Account            │                                                    │
│  • Profile         │                                                    │
│  • Security        │                                                    │
│                    │                                                    │
│ Users (Admin+)     │                                                    │
│  • All Users       │                                                    │
│                    │                                                    │
│ Danger Zone        │                                                    │
│ (Admin & User)     │                                                    │
│  • Deactivate &    │                                                    │
│    Delete          │                                                    │
└────────────────────┴────────────────────────────────────────────────────┘
```

---

## 2. Settings Sidebar Structure (Sections & Sub-Options)

The Settings Sidebar is driven by a typed, extensible hierarchical registry (`section` → `items[]`), allowing future application-wide settings to be added cleanly.

### 1. Account (All Authenticated Roles)
- **Profile (`/settings/profile`)** — Default active route when entering `/settings`:
  - **Profile Subsection:**
    - **Avatar:** Upload/update or remove user profile picture (validated client & server: allowlist `image/jpeg`, `image/png`, `image/webp` — **SVG strictly blocked** to prevent XSS; max size `2 MB`; ready for Cloudflare R2 presigned storage swap).
    - **Role** (read-only plain text), **First Name** (`firstName`), **Last Name** (`lastName`) with dirty-state-gated **Save**.
  - **Change Email Subsection:**
    - **Current email** (read-only), **New email**, and **Current password**.
    - **Inbox-Verified OTP Flow:** Verifies current password + uniqueness → Step 1 warning confirmation (`ConfirmActionDialog` with `"This action cannot be undone."`) → sends 6-digit hashed OTP (`10`-minute TTL, max `5` attempts) via the pluggable email service (`src/server/email/`) → Step 2 OTP verification dialog (`InputOTP` + 30s resend) → updates `user.email` and sends a security notice to the previous email.
- **Security (`/settings/security`):**
  - **Password:** Current password, New password, Confirm password (all with eye toggles) alongside a live 5-point password requirements checklist (`>= 12` chars, uppercase, lowercase, number, special, match). Updating password revokes all other active sessions and clears `must_change_password` + `encrypted_temp_password`.
  - **Two-Step Verification (2FA):** Displays status (`Enabled` with enabled duration computed from `two_factor.created_at`, or `Disabled` with an **Enable** CTA). Enabling 2FA from Settings opens an in-place **Enable Two-Step Verification** dialog (current password verification → QR/Manual setup key + centered 6-digit OTP verification → backup codes gated by copy or explicit acknowledgement) without redirecting to `/setup-2fa` (which is reserved strictly for first-login onboarding per `ADR-002`). Disabling 2FA uses the 2-step `ConfirmActionDialog` (warning → type `disable`), clears authenticator/backup codes, and revokes other active sessions.
    - **Backup Codes:** When 2FA is enabled, displays only the remaining unused recovery codes from encrypted `two_factor.backup_codes` in a centered **2 columns × 4 rows** grid (`8` single-use `XXXXX-XXXXX` codes). Codes are masked by default (`•••••-•••••`) and plaintext codes are never sent on initial page load (`getOwnTwoFactorStatus` returns only `backupCodesCount`). Clicking the show/hide eye toggle or **Copy** prompts for **current password verification** in a dialog (`revealOwnBackupCodesFn`), surfacing success/failure via toast notifications and recording a `user.two_factor.backup_codes_viewed` audit log entry. The **Generate new codes** action is shown **only** when all existing backup codes have been exhausted (`0` remaining), enforced both in the UI and server-side (`BACKUP_CODES_STILL_AVAILABLE`), generating 8 new encrypted codes and logging `user.two_factor.backup_codes_regenerated`.
  - **Active Sessions:** Lists active PostgreSQL sessions with OS-parsed **Device** column (`(Current)` indicator), IP address, and per-row **Log out** button gated by the 2-step `ConfirmActionDialog` (warning if logging out the current session).
  - **Past Activity:** Lists completed sessions from `session_activity` (OS, IP, logged-in timestamp, logged-out timestamp, duration) with a centered icon empty state.

### 2. Users (Role-Gated: `SUPER_ADMIN` and `ADMIN` Only)
- **All Users (`/settings/users`):**
  - Role-grouped subsections inside `SectionedSettingsLayout` with `shadcn/ui` `Table`:
    - `SUPER_ADMIN` views **Super Admin**, **Admin**, and **User** subsections.
    - `ADMIN` views **User** subsection only.
  - **Status Column:** Displays **Inactive** while `status === 'ACTIVE'` and `must_change_password === true` (until the user signs in with their temporary password and sets a new password on `/change-password`, which revokes the temporary session and redirects to `/login` before `/setup-2fa` onboarding), **Active** once password is changed, and **Suspended** when suspended.
  - **Add User Dialog (`AddUserDialog`):** Triggered from the **Add user** header action button in All Users (not a separate sidebar route). Collects **First name**, **Last name**, **Email** (with helper text noting that an invite link and temporary credentials will be sent to this address), **Confirm email** (validated for case-insensitive match), and **Role** (filtered by actor role), with an **Invite user** submit button (no manual temporary password input). On submit, the server generates a compliant 16-character temporary password (`generateCompliantTemporaryPassword()`), hashes and encrypts it into `user.encrypted_temp_password`, emails the new user via `sendUserInviteEmail` (`UserInviteEmail` React Email template) with the production login URL (`{BETTER_AUTH_URL}/login`), email, temporary password, and 24-hour expiry instructions, records `inviteEmailSent` in the `user.created` audit log, and surfaces a success or failure toast to the administrator.
  - **Row Actions Dropdown (all actions disabled on the currently logged-in user's own row):**
    - **Edit user (`EditUserDialog`):** Gated by `users.edit`. Allows updating another managed user's **First Name**, **Last Name**, **Email**, and (for `SUPER_ADMIN` only) **Role** (`USER ↔ ADMIN ↔ SUPER_ADMIN`). Enforces email uniqueness, prevents demoting the last active `SUPER_ADMIN`, immediately revokes all active sessions for the target user when role or email changes, and appends a zero-PII `user.updated` audit log entry.
    - **Copy user:** Enabled **only** when the user's status is **Inactive** (disabled for Active/Suspended). Retrieves the temporary password from AES-256-GCM encrypted `user.encrypted_temp_password` (never plaintext; automatically wiped to `NULL` when the user changes their password) and copies Application URL, Email, and Temporary Password to clipboard.
    - **Suspend / Reactivate:** 2-step `ConfirmActionDialog` flow; suspending immediately revokes all active sessions.
    - **Reset 2FA:** 2-step `ConfirmActionDialog` flow; clears authenticator/backup codes and revokes all active sessions.
    - **Delete:** 2-step `ConfirmActionDialog` flow (warning with `"This action cannot be undone."` → type `delete`).
- **Visibility:** Hidden completely in the sidebar for `USER` accounts and enforced server-side (`403 Forbidden` on both route loaders and server functions).

### 3. Danger Zone (`ADMIN` and `USER` Only — Hidden for `SUPER_ADMIN`)
- **Deactivate & Delete (`/settings/danger-zone`):**
  - Split into two subsections inside `SectionedSettingsLayout`:
    - **Deactivate:** Clear warning banner explaining immediate sign-out and admin-only reactivation while preserving data.
    - **Permanent Delete:** Clear warning banner explaining irreversible erasure of account, credentials, 2FA, and sessions.
  - Both actions prompt for **Current password verification in a dialog**, and upon valid verification proceed into the **2-step `ConfirmActionDialog` flow** (warning → type `deactivate` or `delete`).
  - **Super Admin Governance Rule:** Danger Zone is **hidden from the sidebar**, redirected to `/settings/profile`, and blocked server-side (`403 Forbidden`) for `SUPER_ADMIN` accounts — a `SUPER_ADMIN` cannot deactivate or delete themselves and must be managed by another `SUPER_ADMIN` from **All Users**.

---

## 3. Three-Tier Role Hierarchy & Authorization Matrix

Inhouse Monitoring enforces a strict **3-tier role hierarchy**:

`SUPER_ADMIN` > `ADMIN` > `USER`

| Action | `SUPER_ADMIN` | `ADMIN` | `USER` |
|---|---|---|---|
| Edit own Profile, Email (OTP), Password, 2FA, Sessions | Allowed | Allowed | Allowed |
| Danger Zone (Self-Deactivate / Self-Delete) | **Hidden / Forbidden (`403`)** (requires peer `SUPER_ADMIN`) | Allowed | Allowed |
| Create `SUPER_ADMIN` account | **Allowed** | Forbidden (`403`) | Forbidden (`403`) |
| Create `ADMIN` account | **Allowed** | Forbidden (`403`) | Forbidden (`403`) |
| Create `USER` account | **Allowed** | **Allowed** | Forbidden (`403`) |
| Edit managed user details (First Name, Last Name, Email) | **Allowed** (never self) | **Allowed** (`USER` only, never self) | Forbidden (`403`) |
| Promote / demote user role (`USER ↔ ADMIN ↔ SUPER_ADMIN`) | **Allowed** (never self, never last active `SUPER_ADMIN`) | Forbidden (`403`) | Forbidden (`403`) |
| Suspend / Reactivate / Reset 2FA / Delete other `SUPER_ADMIN` | **Allowed** (never self) | Forbidden (`403`) | Forbidden (`403`) |
| Suspend / Reactivate / Reset 2FA / Delete `ADMIN` accounts | **Allowed** | Forbidden (`403`) | Forbidden (`403`) |
| Suspend / Reactivate / Reset 2FA / Delete `USER` accounts | **Allowed** | **Allowed** | Forbidden (`403`) |
| Copy credentials for Inactive managed user | **Allowed** (Inactive only) | **Allowed** (`USER` Inactive only) | Forbidden (`403`) |
| Access `/settings/users` | **Allowed** | **Allowed** | Forbidden (`403`) |

### Server-Side Enforcement & Security Rules
1. **Never trust client role or target role:** Every TanStack Start server function and API handler must verify the caller's session, active status (`status === 'ACTIVE'`), and role via `requireAuth()` / `requireRole()`, and validate target-role permissions via `canCreateRole()` / `canManageUser()` while strictly blocking `target.id === session.user.id`.
2. **No privilege escalation:** An `ADMIN` must never be able to create an `ADMIN`/`SUPER_ADMIN` or modify/suspend/delete an `ADMIN` or `SUPER_ADMIN`.
3. **Immediate session revocation:** Changing password, changing another user's role or email, suspending a user, disabling/resetting 2FA, or deactivating an account immediately revokes affected sessions in PostgreSQL and records `logged_out_at` in `session_activity`.
4. **Encrypted Temporary Passwords Only While Inactive:** Never store plaintext passwords in PostgreSQL. Store temporary passwords encrypted with AES-256-GCM (`BETTER_AUTH_SECRET`-derived key) in `user.encrypted_temp_password` strictly while `must_change_password = true`, and wipe to `NULL` immediately upon password change.
5. **Public sign-up stays disabled:** `disableSignUp: true` remains enabled in Better Auth.
6. **Immutable Audit Logging (`ADR-001` Section 16):** Every sensitive settings/user mutation (profile/email update, password change, 2FA disable/reset, session revocation, user created, credentials copied, user suspended/reactivated/deleted, self-deactivation/self-deletion) appends an immutable `audit_log` entry without storing plaintext passwords, OTPs, or tokens.

---

## 4. Schema & Localization Impact

### Database Schema (`src/db/schema.ts`)
- Extend `user_role` enum: `pgEnum("user_role", ["SUPER_ADMIN", "ADMIN", "USER"])`.
- Add `user_status` enum: `pgEnum("user_status", ["ACTIVE", "SUSPENDED"])`.
- Add `first_name`, `last_name`, `must_change_password` (default `false`), and nullable `encrypted_temp_password` on `user`.
- Add `created_at` on `two_factor` for accurate 2FA enabled duration.
- Add `session_activity` table (`id`, `session_id`, `user_id`, `ip_address`, `user_agent`, `logged_in_at`, `logged_out_at`) wired to Better Auth session hooks and manual revocations.
- Add append-only `audit_log` table (`id`, `actor_id`, `action`, `resource`, `resource_id`, `metadata`, `ip_address`, `user_agent`, `created_at`).
- Track all schema changes with explicit Drizzle migrations (`0001`–`0004`).

### Internationalization (`ADR-004`)
- All `/settings/*` sidebar sections, sub-options, form labels, validation errors, role labels, status labels, session controls, 2-step confirmation dialogs, and danger-zone warnings live in `src/i18n/locales/{en,ta,si}/settings.json` with 100% key parity across English, Tamil, and Sinhala.

### UI Design (`ADR-003`)
- Clean, restrained Vercel/shadcn settings layout — no marketing taglines, no nested bordered card chrome, right-aligned form and dialog footer buttons, reusable `ConfirmActionDialog` for sensitive actions, and full mobile responsiveness.

---

## 5. AI Agent Rules

AI coding agents implementing or modifying `/settings` or user management MUST:
1. Enforce the `SUPER_ADMIN` > `ADMIN` > `USER` hierarchy and non-self guards in server-side services and guards (never UI-only).
2. Keep `disableSignUp: true` in Better Auth and never expose a public registration route.
3. Never store plaintext passwords in PostgreSQL or `localStorage`; clear `encrypted_temp_password` whenever a user updates their password.
4. Keep Danger Zone hidden and server-blocked for `SUPER_ADMIN` accounts.
5. Maintain 100% trilingual key parity (`en`, `ta`, `si`) in `settings.json` and append `audit_log` entries for all sensitive mutations.
