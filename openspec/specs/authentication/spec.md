# authentication Specification

## Purpose
TBD - created by archiving change auth-and-email-foundation. Update Purpose after archive.

## Requirements

### Requirement: Login-Only Credential Authentication
The system SHALL authenticate pre-provisioned `SUPER_ADMIN` and `ADMIN` accounts using email and password via Better Auth, and SHALL NOT expose public sign-up or OAuth registration endpoints or UI.

#### Scenario: Valid administrator signs in before 2FA enrollment
- **WHEN** a provisioned administrator with `twoFactorEnabled = false` submits valid email and password credentials on `/login`
- **THEN** the server authenticates the user and redirects them to `/setup-2fa`

#### Scenario: Valid administrator signs in with 2FA enabled
- **WHEN** a provisioned administrator with `twoFactorEnabled = true` submits valid email and password credentials on `/login`
- **THEN** Better Auth issues a two-factor challenge and navigates the user to `/verify-2fa`

#### Scenario: Invalid credentials do not leak account existence
- **WHEN** an unknown email or incorrect password is submitted on `/login`
- **THEN** the system displays a generic `"Invalid email or password."` error without disclosing which field failed

### Requirement: Mandatory First-Login 2FA Enrollment
The system SHALL require authenticated users without 2FA enabled to complete a dedicated login-only 2FA onboarding flow on `/setup-2fa` before accessing `/_app/*` routes, separate from logged-in Settings 2FA management. When arriving directly from `/login`, `/setup-2fa` SHALL NOT re-prompt for the user's password or display a Sign out button, SHALL render evenly padded QR/Manual tabs and a centered 6-digit OTP input, and SHALL block continuing to `/dashboard` until the user copies or explicitly acknowledges saving their backup codes.

#### Scenario: Unenrolled user attempts to visit protected route
- **WHEN** an authenticated user with `twoFactorEnabled = false` navigates to `/dashboard`
- **THEN** the server-side route guard redirects them to `/setup-2fa`

#### Scenario: First-login user transitions directly from `/login` to QR/TOTP setup
- **WHEN** a user with `twoFactorEnabled = false` submits valid email and password credentials on `/login`
- **THEN** the application redirects to `/setup-2fa` and initiates TOTP enrollment immediately without asking for their password again, displays no Sign out button, renders balanced tab spacing for `QR code` / `Manual setup key`, and center-aligns the 6-digit `Code` OTP input

#### Scenario: Direct navigation or page reload on `/setup-2fa` without in-memory login handoff
- **WHEN** an authenticated user with `twoFactorEnabled = false` opens or refreshes `/setup-2fa` directly without an active login handoff
- **THEN** `/setup-2fa` displays a fallback password confirmation step (without a Sign out button) before proceeding to QR/Manual setup

#### Scenario: Administrator completes TOTP enrollment
- **WHEN** the user adds the QR code or masked manual setup key to an authenticator app, verifies a valid 6-digit TOTP code on `/setup-2fa`, and advances to the backup codes step
- **THEN** `twoFactorEnabled` becomes `true`, the 8 recovery backup codes are displayed once with a **Copy codes** button and a saved-codes acknowledgement checkbox, and the **Continue** button remains disabled until the user copies the codes or checks the acknowledgement before navigating to `/dashboard`

#### Scenario: User skips Authenticator App setup on `/setup-2fa`
- **WHEN** a user on `/setup-2fa` clicks **Skip for now** (displayed alongside a *"We don't recommend skipping authenticator setup."* notice)
- **THEN** any unverified TOTP row is removed, `twoFactorEnabled` is enabled for Email OTP verification (`hasAuthenticator = false`), an audit log entry is written, and the user proceeds to `/dashboard`

### Requirement: Mandatory First-Login Password Change Before 2FA Onboarding
When an invited/provisioned user with `mustChangePassword = true` signs in with their temporary password, the system SHALL redirect them to a dedicated `/change-password` route inside the `/_auth` layout **before** `/setup-2fa` or any `/_app/*` / `/_settings/*` route. The `/change-password` page SHALL display **New password** and **Confirm password** fields with a live 5-point password requirements checklist (including password match) below the inputs. Upon submitting a compliant new password, the server (`completeInitialPasswordChangeFn`) SHALL hash and store the new password, set `mustChangePassword = false`, wipe `encryptedTempPassword`, revoke all active sessions, log `user.password.initial_changed`, and redirect the user back to `/login`. When the user signs in again with their new password, the system SHALL route them to `/setup-2fa` where they may enable Authenticator 2FA or skip for now.

#### Scenario: Invited user signs in with temporary password and activates account
- **WHEN** an invited user with `mustChangePassword = true` signs in on `/login` using their emailed temporary password
- **THEN** the application redirects them to `/change-password` (not `/settings/security` or `/setup-2fa`), displays New password and Confirm password inputs with live password requirements below, and upon submission updates the password, clears `mustChangePassword` and `encryptedTempPassword`, revokes the temporary session, and redirects to `/login`

#### Scenario: Activated user signs in with new password and enters 2FA onboarding
- **WHEN** the user signs in on `/login` with their newly set password (`mustChangePassword = false`, `twoFactorEnabled = false`)
- **THEN** the application redirects them to `/setup-2fa`, where they can either enable two-factor authentication or click **Skip for now** to reach `/dashboard`

#### Scenario: User without Authenticator App views `/auth/challenge`
- **WHEN** a user with `hasAuthenticator = false` signs in and lands on `/auth/challenge`
- **THEN** the **Authenticator app** option displays a **"Needs setup"** description; clicking it routes through Email OTP verification (`afterVerify=setup-2fa`) and redirects directly to `/setup-2fa`, whereas users with `hasAuthenticator = true` go directly to `/auth/challenge/authenticator`

### Requirement: Multi-Method 2FA Verification on Sign-In
The system SHALL allow enrolled users on `/verify-2fa` to verify using an Authenticator App (TOTP) code, an Email OTP sent through the pluggable email service, or a one-time backup code.

#### Scenario: User verifies with Authenticator App or Email OTP
- **WHEN** the user submits a valid 6-digit TOTP code or requests and submits a valid 6-digit Email OTP on `/verify-2fa`
- **THEN** the session is finalized and the user is redirected to `/dashboard`

### Requirement: Manual Two-Account Provisioning
The system SHALL provide an idempotent CLI script (`scripts/seed-admins.ts`) that provisions at most one `SUPER_ADMIN` and one `ADMIN` account using Better Auth password hashing without committing credentials to version control.

#### Scenario: Seeding respects the two-account ceiling
- **WHEN** `scripts/seed-admins.ts` is executed with `SUPER_ADMIN` credentials
- **THEN** it creates the `user` and credential `account` rows transactionally and skips duplicate emails or roles on subsequent runs

### Requirement: Localized Authentication Screens
All authentication routes (`/login`, `/change-password`, `/setup-2fa`, `/verify-2fa`, `/forgot-password`, `/reset-password`) SHALL render all headings, form labels, buttons, tabs, cooldown/limit notices, validation messages, error messages, and toast notifications in the active locale (`en`, `ta`, or `si`) loaded from `auth.json` and `common.json`, and SHALL display the language switcher dropdown in the top-right corner of the `/_auth` layout.

#### Scenario: Switching language on `/login` updates form and validation copy
- **WHEN** an unauthenticated user on `/login` switches the top-right language dropdown from `English` to `தமிழ்` or `සිංහල`
- **THEN** the heading, `Email` / `Password` labels, submit button, and any Zod or sign-in error messages render in the newly selected language without losing layout responsiveness on mobile viewports

#### Scenario: Switching language during 2FA setup and verification
- **WHEN** a user on `/setup-2fa` or `/verify-2fa` switches languages
- **THEN** all tabs (`QR code` / `Manual setup key`, `Authenticator` / `Email OTP`), OTP labels, resend cooldown text, backup code controls, and toast notifications render in the selected language without clipping Tamil or Sinhala glyphs

#### Scenario: Switching language on `/forgot-password` or `/reset-password`
- **WHEN** a user on `/forgot-password` or `/reset-password` switches the top-right language dropdown between `English`, `தமிழ்`, and `සිංහල`
- **THEN** all step headings, OTP/2FA tabs, password requirement indicators, expired-link notices, and validation errors update immediately without clipping

### Requirement: Three-Tier Role Enum and Active Account Enforcement
The authentication system SHALL support `SUPER_ADMIN`, `ADMIN`, and `USER` roles on the `user` table and SHALL reject suspended accounts (`status = "SUSPENDED"`) from accessing protected routes or server functions.

#### Scenario: Suspended user attempts to access a protected route
- **WHEN** a user whose `status` is `"SUSPENDED"` makes a request to any `/_app/*` or `/_settings/*` route or server function
- **THEN** `requireAuth()` rejects the request and prevents access to protected resources

### Requirement: Zero-Enumeration Self-Service Password Recovery
The system SHALL provide a **Forgot password?** link on `/login` leading to `/forgot-password` so any active user (`SUPER_ADMIN`, `ADMIN`, or `USER`) can recover a forgotten password without revealing account existence, role, or suspension status. Submitting any valid email SHALL always advance to the OTP step with neutral copy; only active accounts within the rolling 24-hour cap (3 sends, 60-second cooldown) SHALL receive a hashed 6-digit OTP (10-minute TTL, max 5 attempts).

#### Scenario: Unknown or suspended email submitted on `/forgot-password`
- **WHEN** a user submits an unknown email address or the email of a suspended account on `/forgot-password`
- **THEN** the system does not send a recovery email and advances the UI to the OTP verification step with the same neutral copy shown for eligible active accounts

#### Scenario: Active user requests and resends recovery OTP within the 24-hour cap
- **WHEN** an active user requests a recovery OTP on `/forgot-password` and later clicks **Resend code** after the 60-second cooldown
- **THEN** the system sends up to 3 recovery OTP emails within a rolling 24-hour window, invalidating any previously issued OTP for that user

#### Scenario: User exceeds the 3-per-24-hour recovery OTP limit
- **WHEN** an active user attempts to request or resend a 4th recovery OTP within 24 hours
- **THEN** the system does not send another email and instructs the user to wait 24 hours or contact an administrator for assistance

### Requirement: Conditional Two-Factor Verification During Password Recovery
After a user verifies their recovery Email OTP on `/forgot-password`, if the account has `twoFactorEnabled = true`, the system SHALL require a second verification step using an **Authenticator App (TOTP)** code or a one-time **Backup Code** (excluding Email OTP) before allowing password reset. If `twoFactorEnabled = false`, the system SHALL proceed directly to the new password step.

#### Scenario: Enrolled user verifies Email OTP then TOTP or Backup Code
- **WHEN** an active user with `twoFactorEnabled = true` submits a valid Email OTP on `/forgot-password`
- **THEN** the server consumes the Email OTP, issues a short-lived single-use 2FA challenge token, prompts for a 6-digit Authenticator App code or Backup Code (without offering Email OTP), and only unlocks the new password step after valid 2FA verification

#### Scenario: Unenrolled user verifies Email OTP
- **WHEN** an active user with `twoFactorEnabled = false` submits a valid Email OTP on `/forgot-password`
- **THEN** the server consumes the Email OTP and proceeds directly to the new password step

### Requirement: Single-Use Password Reset Completion & Admin Link Handling
The system SHALL complete password resets from `/forgot-password` and `/reset-password?token=...` using a SHA-256-hashed, single-use reset token and the 5-point strong password policy. Loading `GET /reset-password?token=...` SHALL validate without consuming the token. On successful submission, the server SHALL update the password hash, revoke all active sessions, clear `mustChangePassword` and `encryptedTempPassword`, consume the token, log `user.password.reset_completed`, send a security alert email, and redirect to `/login`.

#### Scenario: User completes password reset via 24-hour admin link
- **WHEN** a user opens a valid, unexpired `/reset-password?token=...` link and submits a compliant new password and confirmation
- **THEN** the server updates the password, revokes all active sessions, clears temporary-password flags, consumes the token, logs `user.password.reset_completed`, notifies the user by email, and redirects to `/login` so the user can sign in and reach `/dashboard`

#### Scenario: User opens an expired, already-used, or invalid reset link
- **WHEN** a user visits `/reset-password?token=...` after 24 hours, after the link has already been used, or after a newer reset link superseded it
- **THEN** the page displays a localized invalid/expired link state instructing the user to contact an administrator for a new link

### Requirement: Session Lifecycle & Deduplicated Page View Auditing
The system SHALL record `auth.login` and `auth.logout` entries in `audit_log` on session creation and deletion. Authenticated route transitions under `/_app/*` and `/_settings/*` SHALL record `page.viewed` entries using normalized pathnames without query strings (zero PII), deduplicated server-side within a 30-second window per `(actorId, path)` and failing open so navigation is never blocked.

#### Scenario: User navigates across authenticated pages
- **WHEN** an authenticated user navigates from `/dashboard` to `/beneficiaries?search=881234567V`
- **THEN** the system records a `page.viewed` entry with `resourceId = "/beneficiaries"` and strips the query string so no searched NIC or PII enters `audit_log`

#### Scenario: Rapid repeated navigation to the same page
- **WHEN** the same user triggers two page-view events for `/dashboard` within 30 seconds
- **THEN** the server deduplicates the second request and stores only one `page.viewed` row for that 30-second window

#### Scenario: User signs in and signs out
- **WHEN** a user establishes a new session or signs out of an active session
- **THEN** Better Auth session hooks record `auth.login` and `auth.logout` entries in `audit_log` with IP address and user agent
