# settings Specification

## Purpose
Canonical specification for the Inhouse Monitoring `/settings` workspace: profile & inbox-verified email management, password & 2FA security, active sessions & past activity history, hierarchical role-based user management with encrypted inactive-user credential sharing, and Danger Zone self-deactivation/deletion.

## Requirements

### Requirement: Dedicated Settings Layout with Shared Top Bar and Nested Sidebar
The system SHALL provide a `/settings` workspace that preserves the dashboard `AppTopbar`, replaces the dashboard sidebar with a hierarchical **Settings Sidebar** (`Account` → Profile, Security; `Users` → All Users when permitted; `Access Control` → Role Permissions for `SUPER_ADMIN` only; `Danger Zone` → Deactivate & Delete for `ADMIN`/`USER` when permitted), includes a back-to-dashboard link, and collapses into a mobile `Sheet` drawer on viewports below `md`. Multi-section settings pages SHALL use a non-collapsible inner section sidebar synced with single-open, non-collapsible `shadcn/ui` Accordions (`SectionedSettingsLayout`) with contained content-area-only scrolling (`containScroll = true` by default) so page headings and section navigation remain fixed while only the active content pane scrolls (including the Audit Logs table/pagination area).

#### Scenario: Administrator opens Settings from User Avatar menu
- **WHEN** an authenticated user clicks **Settings** in the Top Bar User Avatar dropdown
- **THEN** the application navigates to `/settings/profile`, keeping the same Top Bar and displaying the role-appropriate Settings Sidebar sections

#### Scenario: Super Admin sees Access Control section in Settings Sidebar
- **WHEN** an authenticated `SUPER_ADMIN` enters `/settings`
- **THEN** the Settings Sidebar displays the **Access Control** section with **Role Permissions** (`/settings/access-control`), while **Danger Zone** remains hidden

#### Scenario: Admin or User does not see Access Control section
- **WHEN** an authenticated `ADMIN` or `USER` enters `/settings`
- **THEN** the **Access Control** section is absent from the Settings Sidebar, and visibility of **Users** and **Danger Zone** reflects their resolved RBAC permissions

### Requirement: Profile & Inbox-Verified Email Management
Every authenticated user SHALL be able to update their Avatar (`JPG`, `PNG`, `WebP` <= 2 MB, SVG blocked), First Name, and Last Name on `/settings/profile`, and change their Email through a password-verified, 2-step confirmation + 6-digit inbox OTP flow (`10`-minute TTL, max `5` attempts) that sends a security notice to the previous email address.

#### Scenario: Changing email verifies current password and new inbox ownership
- **WHEN** a user submits a new email and current password on `/settings/profile`
- **THEN** the server verifies their current password and email uniqueness, sends a 6-digit hashed OTP to the new email after confirmation, updates `user.email` only after valid OTP verification, sends a security notice to the old email, and writes audit log entries

### Requirement: Security, Two-Step Verification, Active Sessions & Past Activity
Every authenticated user SHALL be able to manage their password, Two-Step Verification (enable via an in-place Settings dialog without navigating to `/setup-2fa`, disable via 2-step confirmation, and password-gated backup codes), active sessions, and past activity on `/settings/security`.

#### Scenario: Logged-in user enables Two-Step Verification in Settings
- **WHEN** an authenticated user with 2FA disabled clicks **Enable** in the Two-Step Verification section of `/settings/security`
- **THEN** the system opens an in-place Settings enrollment dialog (current password verification → QR/Manual setup key with balanced tab spacing and centered 6-digit OTP verification → backup codes requiring copy or explicit acknowledgement before closing) and refreshes the Settings Security status without redirecting to `/setup-2fa`

#### Scenario: User logs out an active session or disables 2FA
- **WHEN** a user confirms logging out a session or disabling 2FA via the 2-step `ConfirmActionDialog`
- **THEN** the server performs the mutation, records session logout timestamps in `session_activity`, writes an `audit_log` entry, and signs the user out immediately if they revoked their current session

#### Scenario: User views, copies, or regenerates backup codes
- **WHEN** a user with 2FA enabled clicks the show/hide eye icon or **Copy** on `/settings/security`
- **THEN** a password verification dialog prompts for their current password; on invalid password an error toast is shown, and on valid password the remaining unused backup codes are decrypted and revealed (or copied) with a success toast and an `audit_log` entry; once all codes are used (`0` remaining), the 2 × 4 grid is replaced by **Generate new codes** to issue 8 fresh codes

### Requirement: Three-Tier Role Hierarchy & User Management
The system SHALL enforce both resolved RBAC `users.*` permissions and the `SUPER_ADMIN` > `ADMIN` > `USER` hierarchy on UI and server for `/settings/users`:
- Access to `/settings/users` and each user management action (`users.list.view`, `users.create`, `users.edit`, `users.credentials.copy`, `users.status.manage`, `users.two_factor.reset`, `users.password.reset`, `users.delete`) SHALL require the corresponding RBAC permission for the caller's role.
- `SUPER_ADMIN` views role-grouped tables (**Super Admin**, **Admin**, **User**), may create `SUPER_ADMIN`, `ADMIN`, and `USER` accounts via `AddUserDialog`, and may manage other `SUPER_ADMIN`, `ADMIN`, and `USER` accounts; all row actions remain disabled on their own row (`row.id === user.id`) and blocked server-side.
- `ADMIN` views the **User** table and may create and manage `USER` accounts only.
- Newly created users display status **Inactive** until they sign in with their temporary password, set a new password on `/change-password` (`must_change_password = false`, which signs them out to `/login` before `/setup-2fa` onboarding), after which they become **Active** (or **Suspended** when suspended).
- `AddUserDialog` collects First Name, Last Name, Email (with helper text noting that an invite link and temporary credentials will be sent to that email), Confirm Email (validated for case-insensitive match), and Role, and submits via an **Invite user** button (without a manual temporary password field). On submit, the server generates a compliant temporary password, stores its hash and AES-256-GCM encrypted copy (`encrypted_temp_password`), sends a 24-hour invitation email containing the production login URL (`{BETTER_AUTH_URL}/login`), email, and temporary password, records `inviteEmailSent` in `audit_log`, and returns a result that displays a success or failure toast to the administrator.
- In the **All Users** table, **Copy user** is enabled only for **Inactive** rows and retrieves the temporary password from AES-256-GCM encrypted `user.encrypted_temp_password` (which is automatically wiped to `NULL` upon password change).
- **Edit user (`EditUserDialog`, gated by `users.edit`):** `SUPER_ADMIN` may update another user's First Name, Last Name, Email, and Role (`USER ↔ ADMIN ↔ SUPER_ADMIN`), while `ADMIN` may update First Name, Last Name, and Email of `USER` accounts only (role remains `USER`). The server SHALL block self-editing via User Management (`403 Forbidden`), enforce email uniqueness, block demoting the last active `SUPER_ADMIN`, immediately revoke all active sessions of the target user whenever their role or email changes, and append an immutable `user.updated` audit log entry without plaintext PII.
- All user management actions (**Suspend**, **Reactivate**, **Reset 2FA**, **Delete**) use the 2-step `ConfirmActionDialog` flow (with typed `delete` confirmation for permanent deletion) and append immutable `audit_log` entries.

#### Scenario: Super Admin promotes or demotes a user and updates their details
- **WHEN** a `SUPER_ADMIN` edits another user via `EditUserDialog` and changes their role (e.g., `USER` to `ADMIN`) or email
- **THEN** the server validates permissions, email uniqueness, and the last-active-Super-Admin guard, updates the user record, revokes all active sessions for that user so new permissions take effect immediately, and records a `user.updated` audit log entry

#### Scenario: ADMIN attempts to edit an ADMIN/SUPER_ADMIN or promote a USER
- **WHEN** an `ADMIN` submits an edit request targeting a non-`USER` account or attempting to assign a role other than `USER`
- **THEN** the server rejects the request with `403 Forbidden`

#### Scenario: ADMIN attempts to create or manage an ADMIN or SUPER_ADMIN
- **WHEN** an `ADMIN` opens `AddUserDialog` or submits a mutation targeting an `ADMIN` or `SUPER_ADMIN` role
- **THEN** the UI only offers `USER` as a creatable role and the server rejects any higher-role target with `403 Forbidden`

#### Scenario: Super Admin invites a user via email and manages credentials while Inactive
- **WHEN** a `SUPER_ADMIN` submits `AddUserDialog` with matching **Email** and **Confirm email** values and clicks **Invite user**
- **THEN** the server generates a compliant temporary password, creates the user as **Inactive**, sends an invitation email with the application login URL, email, temporary password, and 24-hour expiry notice, displays a success toast (or failure toast if email delivery fails), keeps **Copy user** enabled on the **Inactive** row as a fallback, and once the user changes their password their status becomes **Active**, `encrypted_temp_password` is cleared, and **Copy user** is disabled

#### Scenario: Super Admin disables user deletion for Admin via RBAC
- **WHEN** `users.delete` is toggled OFF for `ADMIN` while `users.list.view` remains ON
- **THEN** `ADMIN` users can still view `/settings/users`, the **Delete** row action is hidden or disabled, and direct calls to `deleteManagedUserFn` return `403 Forbidden`

### Requirement: Danger Zone Deactivation & Permanent Deletion (Non-Super-Admin)
Authenticated `ADMIN` and `USER` accounts SHALL have access to `/settings/danger-zone` with two subsections: **Deactivate** (suspends the account, revokes all sessions, preserves data for admin reactivation) and **Permanent Delete** (irreversibly removes account, credentials, 2FA, and sessions). Both actions require verifying the current password in a dialog followed by the 2-step `ConfirmActionDialog` flow (typing `deactivate` or `delete`). Danger Zone SHALL be hidden from the sidebar, redirected on `/settings/danger-zone`, and rejected server-side (`403 Forbidden`) for `SUPER_ADMIN` accounts so another `SUPER_ADMIN` must manage them from **All Users**.

#### Scenario: SUPER_ADMIN attempts to access Danger Zone
- **WHEN** a `SUPER_ADMIN` navigates to `/settings/danger-zone` or invokes self-deactivation/self-deletion server functions
- **THEN** Danger Zone is absent from the sidebar, the route redirects to `/settings/profile`, and the server returns `403 Forbidden`

### Requirement: Localized Settings Copy
All Settings Sidebar sections, sub-options, forms, tables, dialogs, validation errors, toasts, and RBAC Access Control dashboard labels (feature group headings, feature names and descriptions, role headers, locked-toggle tooltips, parent-dependency badges, reset confirmation copy, and Access Denied states) SHALL be loaded from `src/i18n/locales/{en,ta,si}/settings.json` with 100% key parity across English, Tamil, and Sinhala.

#### Scenario: Switching language updates the Settings workspace
- **WHEN** a user switches the Top Bar language dropdown to `தமிழ்` or `සිංහල` while inside `/settings/*`
- **THEN** all Settings Sidebar items, headings, form labels, dialogs, and validation errors update immediately without clipping or horizontal overflow

#### Scenario: Switching language updates the RBAC dashboard
- **WHEN** a `SUPER_ADMIN` switches the Top Bar language dropdown to `தமிழ்` or `සිංහල` while viewing `/settings/access-control`
- **THEN** all feature group headings, feature titles, descriptions, role column headers, locked tooltips, and confirmation dialogs update immediately without clipping or horizontal overflow

### Requirement: Admin-Initiated Password Reset Link in All Users
Administrators with the `users.password.reset` RBAC permission (parent: `users.list.view`) SHALL have a **Reset password** action in `/settings/users` governed by `canManageUser` and disabled on self and `SUSPENDED` rows. Confirming via the 2-step `ConfirmActionDialog` SHALL supersede prior unused reset links, store a 24-hour SHA-256-hashed single-use token, email the reset link, and record `user.password.reset_link_sent` in `audit_log`.

#### Scenario: Administrator sends a 24-hour password reset link to a manageable active user
- **WHEN** a `SUPER_ADMIN` or `ADMIN` with `users.password.reset` clicks **Reset password** on a manageable non-suspended user row and completes the 2-step confirmation dialog
- **THEN** the server invalidates any previous unused reset link for that user, stores a SHA-256-hashed single-use token with a 24-hour TTL, emails the reset link via `EmailProvider`, writes `user.password.reset_link_sent` to `audit_log`, and displays a localized success toast

#### Scenario: ADMIN attempts to send a password reset link to an ADMIN, SUPER_ADMIN, self, or SUSPENDED user
- **WHEN** an `ADMIN` invokes the reset-link mutation targeting an `ADMIN`, `SUPER_ADMIN`, themselves, or any `SUSPENDED` user
- **THEN** the UI disables or hides the action and the server rejects the request with `403 Forbidden` or a domain validation error

### Requirement: Role-Scoped Audit Log Viewer
The system SHALL provide `/settings/audit-logs` gated by `settings.audit_logs.view` (locked on for `SUPER_ADMIN`, configurable for `ADMIN`, locked off for `USER`). The page SHALL use the shared fixed-height scrollable data-table layout (`DataTableHeader`, `DataTableToolbar`, `DataTableView` with sticky header and clickable rows, and bottom-pinned `DataTablePagination`) with a compact toolbar containing search, a single filter icon button with a `"Filters"` tooltip and active-filter count badge (hidden when `0`) opening a right-side single-open collapsible accordion filter drawer (header **Filters** title with superscript active filter count hidden when `0`, Category, Action, Page, `SUPER_ADMIN`-only User, IP Address, Device, and validated shadcn `Calendar` From/To Date range), and an Export dropdown. `SUPER_ADMIN` SHALL view all audit logs and filter by any specific user (including via a **View audit logs** action in `/settings/users`). `ADMIN` SHALL only view their own audit logs (`actorId = session.user.id` unconditionally enforced server-side). `USER` SHALL be redirected to `/settings/profile` and rejected with `403 Forbidden`.

#### Scenario: SUPER_ADMIN inspects all logs and filters by a specific user
- **WHEN** a `SUPER_ADMIN` opens `/settings/audit-logs` or clicks **View audit logs** on a user row in `/settings/users`
- **THEN** the server returns paginated audit entries across all users (or scoped to the selected `actorId`) inside a fixed-height scrollable table with bottom-pinned pagination, a compact toolbar (search, filter icon button with badge, and export), a right-side filter drawer for category presets (`All Activity`, `Actions Only`, `Page Views`, `Authentication & Security`, `Beneficiaries`, `Users & Access Control`), action, page, user selection, IP address, device, and date range, plus a row detail drawer on click

#### Scenario: ADMIN attempts to query another user's audit logs
- **WHEN** an `ADMIN` opens `/settings/audit-logs` or invokes the audit list server function with another user's `actorId`
- **THEN** the user filter is hidden in the UI and the server unconditionally scopes results to `actorId = session.user.id`

#### Scenario: USER attempts to access `/settings/audit-logs`
- **WHEN** a `USER` navigates to `/settings/audit-logs` or invokes audit log server functions
- **THEN** the sidebar hides Audit Logs, the route redirects to `/settings/profile`, and the server returns `403 Forbidden`

### Requirement: Actor Identity Preservation & Filtered Audit Export
The system SHALL snapshot `actor_email` and `actor_role` on `audit_log` rows at write time so historical entries remain attributable after user deletion. Users with `settings.audit_logs.export` SHALL be able to export filtered audit logs (up to 1,000 rows) to PDF or Excel while recording an `audit_log.exported` entry.

#### Scenario: Viewing historical logs after an actor is permanently deleted
- **WHEN** a `SUPER_ADMIN` views audit logs created by a user whose account was later permanently deleted (`actor_id IS NULL`)
- **THEN** the table and detail drawer display the preserved `actor_email`, `actor_role`, and a localized deleted-user indicator

#### Scenario: Exporting filtered audit logs
- **WHEN** a `SUPER_ADMIN` or authorized `ADMIN` exports filtered audit logs as PDF or Excel
- **THEN** the server enforces role scoping and `settings.audit_logs.export`, returns the matching records (capped at 1,000), and appends an `audit_log.exported` entry

### Requirement: RBAC-Gated Self-Service Account and Security Actions
Voluntary account and security mutations (`settings.profile.edit`, `settings.email.change`, `settings.security.password_change`, `settings.security.two_factor_disable`, `settings.security.sessions_manage`, `settings.danger_zone.deactivate`, `settings.danger_zone.delete`) SHALL enforce the caller's resolved RBAC permissions on both UI and server, while keeping mandatory first-login password changes (`must_change_password = true`) and read-only profile/security viewing unconditionally allowed.

#### Scenario: Voluntary password change disabled while mandatory password change remains allowed
- **WHEN** `settings.security.password_change` is toggled OFF for `USER`
- **THEN** an Active `USER` cannot change their password in `/settings/security` (control disabled/hidden, server returns `403 Forbidden`), whereas an Inactive `USER` with `must_change_password = true` can still complete their mandatory password change
