# email-delivery Specification

## Purpose
Canonical specification for provider-agnostic transactional email delivery, reusable light/dark-compatible React Email templates, and security/invitation email formatting across Inhouse Monitoring.

## Requirements

### Requirement: Pluggable Email Provider Interface
The system SHALL route all transactional emails through a provider-agnostic `EmailProvider` interface resolved by `EMAIL_PROVIDER` so application services have no direct coupling to a specific vendor.

#### Scenario: Sending a 2FA OTP email through the configured provider
- **WHEN** `sendTwoFactorOtpEmail` is called by Better Auth
- **THEN** it formats HTML and plain-text OTP content and delegates delivery to `getEmailProvider().send(...)`

#### Scenario: Missing provider credentials fail fast
- **WHEN** the active email provider adapter is invoked without required API credentials or `EMAIL_FROM` configured
- **THEN** the adapter throws a descriptive configuration error without logging secrets or OTP codes

### Requirement: Reusable Light/Dark-Compatible React Email Templates
All transactional emails (`TwoFactorOtpEmail`, `EmailChangeOtpEmail`, `PasswordResetOtpEmail`, `AdminPasswordResetLinkEmail`, `PasswordChangedNoticeEmail`, `EmailChangedNoticeEmail`, `SupportRequestEmail`, and `UserInviteEmail`) SHALL be built with React Email (`@react-email/components` + `@react-email/render`) using shared reusable layout and content primitives (`src/server/email/templates/components/email-layout.tsx`) styled consistently after the OTP email layout with automatic light/dark theme compatibility (`color-scheme: light dark`, `@media (prefers-color-scheme: dark)`, and Outlook `[data-ogsc]`/`[data-ogsb]` overrides) and both HTML and plain-text rendering.

#### Scenario: Transactional email adapts to light and dark mail clients
- **WHEN** any transactional email is rendered by `src/server/email/email.service.ts`
- **THEN** the rendered HTML uses the shared `EmailLayout` shell with `INHOUSE MONITORING` branding, light-mode inline defaults, dark-mode CSS overrides, automatic HTML escaping for dynamic values, and a corresponding plain-text body

### Requirement: User Invitation Email Delivery
When an administrator invites a new user from Settings → All Users, the system SHALL send a `UserInviteEmail` (`sendUserInviteEmail`) containing the application's configured production login URL (`{BETTER_AUTH_URL}/login`), the recipient's email address, the server-generated compliant temporary password, a primary sign-in CTA with fallback URL, and clear instructions stating that the temporary credentials expire within 24 hours.

#### Scenario: Sending a new user invitation email
- **WHEN** `sendUserInviteEmail` is called with recipient details, `loginUrl`, `temporaryPassword`, and `expiresInHours: 24`
- **THEN** it renders both HTML and plain-text content containing the login URL, email, temporary password, and 24-hour expiry notice and sends the email with tags `["auth", "user-invite"]`

### Requirement: Optional Reply-To Support on Email Provider
The `EmailProvider` contract SHALL accept an optional `replyTo` recipient (`email` and optional `name`), and the Brevo email provider adapter SHALL forward `replyTo` in its transactional email API payload when provided and omit it when absent.

#### Scenario: Sending an email with replyTo through Brevo
- **WHEN** `getEmailProvider().send(...)` is called with a `replyTo` recipient
- **THEN** the Brevo provider includes `replyTo: { email, name }` in its `POST /v3/smtp/email` request body

#### Scenario: Sending an email without replyTo through Brevo
- **WHEN** `getEmailProvider().send(...)` is called without `replyTo`
- **THEN** the Brevo provider omits `replyTo` from its request payload and preserves existing OTP and notification email behavior

### Requirement: Support Request Transactional Email Delivery
The email service SHALL format and deliver support requests to the administrator inbox configured in `ADMINISTRATOR_EMAIL` via the active `EmailProvider`, escaping all user-provided HTML content, preserving message line breaks, setting `replyTo` to the authenticated requester, tagging the message with `["support", type]`, and including requester context (name, email, role, application version, route path, and UTC timestamp).

#### Scenario: Support email reaches administrator inbox with requester context and safe HTML
- **WHEN** a support request containing HTML special characters and multi-line text is dispatched via `sendSupportRequestEmail`
- **THEN** the email is sent to `ADMINISTRATOR_EMAIL` with `replyTo` set to the requester's email and name, subject prefixed with `[Inhouse Monitoring Support] [<Type Label>]`, HTML entities escaped, line breaks preserved as `<br />`, and requester metadata included in both HTML and plain-text bodies

### Requirement: React Email Templates for Password Recovery & Reset
The system SHALL render HTML and plain-text email bodies for password recovery and reset notifications (6-digit recovery OTP, 24-hour administrator-initiated password reset link, and password-changed security alert) using React Email (`@react-email/components` and `@react-email/render`) and deliver them through the existing pluggable `EmailProvider` without coupling application services to a specific transport vendor.

#### Scenario: Rendering and sending a 24-hour admin password reset email
- **WHEN** `sendAdminPasswordResetLinkEmail` is invoked with recipient details and a reset URL
- **THEN** the system renders both HTML and plain-text content from the React Email template stating the 24-hour expiration window and delegates delivery to `getEmailProvider().send(...)`

#### Scenario: Rendering and sending a password recovery OTP email
- **WHEN** `sendPasswordResetOtpEmail` is invoked with recipient details and a 6-digit OTP
- **THEN** the system renders both HTML and plain-text content from the React Email template with the OTP and 10-minute expiry notice and delegates delivery to `getEmailProvider().send(...)`
