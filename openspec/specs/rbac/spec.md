# rbac Specification

## Purpose
TBD - created by archiving change rbac-permissions-dashboard. Update Purpose after archive.

## Requirements

### Requirement: Super Admin Exclusive RBAC Configuration Dashboard
The system SHALL provide a Role-Based Access Control configuration dashboard at `/settings/access-control` under Settings that is accessible exclusively to authenticated `SUPER_ADMIN` accounts. The navigation entry SHALL be completely hidden for `ADMIN` and `USER` accounts, direct route access by non-`SUPER_ADMIN` roles SHALL redirect to `/settings/profile`, and all RBAC management server endpoints SHALL reject non-`SUPER_ADMIN` callers with `403 Forbidden`.

#### Scenario: Super Admin opens the RBAC Configuration Dashboard
- **WHEN** an authenticated `SUPER_ADMIN` clicks **Role Permissions** under **Access Control** in the Settings Sidebar
- **THEN** the application renders `/settings/access-control` inside `SectionedSettingsLayout` grouped by feature domain with a role toggle matrix for `SUPER_ADMIN`, `ADMIN`, and `USER`, a quick search input, and a **Reset to Defaults** button

#### Scenario: Admin or User attempts to access RBAC configuration
- **WHEN** an `ADMIN` or `USER` navigates directly to `/settings/access-control` or invokes any RBAC matrix read/update/reset server function
- **THEN** the Settings Sidebar does not display the Access Control section, the route redirects to `/settings/profile`, and the server returns `403 Forbidden`

### Requirement: Complete Feature Permission Registry and Default Parity
The system SHALL maintain a single typed registry covering every feature across the application domains (**Dashboard & Analytics**, **Organizations**, **Employees**, **Timesheets**, **User Management**, **Account & Security**, **Access Control**, and **Audit Logs**), with explicit boolean defaults for `SUPER_ADMIN`, `ADMIN`, and `USER`. Any unknown or unregistered feature key SHALL fail closed (`false`).

#### Scenario: Initial rollout preserves existing role access
- **WHEN** the application runs after migrating the `role_permission` table with organization, employee, role-hierarchy, and timesheet permissions
- **THEN** `organizations.*` permissions are enabled exclusively for `SUPER_ADMIN`, `employees.*` management permissions are enabled for `SUPER_ADMIN` and `ADMIN` and disabled for `USER`, `timesheets.own.*` permissions are enabled for all three roles, user management remains enabled for `SUPER_ADMIN` and `ADMIN`, Danger Zone remains locked off for `SUPER_ADMIN`, and Access Control remains locked on exclusively for `SUPER_ADMIN`

#### Scenario: Unknown permission key fails closed
- **WHEN** the authorization layer evaluates an unregistered feature key
- **THEN** access is denied (`false`) and no privilege is granted

### Requirement: Toggle Persistence, Optimistic Updates, and Reset to Defaults
Each configurable `(role, feature)` cell on `/settings/access-control` SHALL render an accessible toggle switch that persists changes immediately to PostgreSQL (`role_permission`) with optimistic UI updates, per-cell in-flight locking, and automatic rollback with an error toast on failure. A **Reset to Defaults** action gated by a 2-step confirmation dialog (typing `reset`) SHALL restore all configurable permissions to their registry defaults.

#### Scenario: Super Admin toggles a feature off for a role
- **WHEN** a `SUPER_ADMIN` toggles off a configurable feature switch for `ADMIN` or `USER`
- **THEN** the switch updates optimistically, persists the updated boolean to `role_permission`, invalidates permission caches, and reverts with an error toast if the server request fails

#### Scenario: Super Admin resets all permissions to defaults
- **WHEN** a `SUPER_ADMIN` clicks **Reset to Defaults** and completes the 2-step confirmation dialog by typing `reset`
- **THEN** all configurable permissions in `role_permission` are restored to their registry defaults, permission caches invalidate immediately, and the dashboard reflects the default state

### Requirement: Immutable Governance Locks and Hierarchy Invariants
The system SHALL enforce immutable governance locks that cannot be overridden through the UI or API: `settings.access_control.manage` SHALL remain locked ON for `SUPER_ADMIN` and locked OFF for `ADMIN` and `USER`, `settings.danger_zone.*` SHALL remain locked OFF for `SUPER_ADMIN`, core authentication and forced first-login password change flows SHALL remain exempt, and `ADR-006` role-hierarchy non-escalation rules SHALL remain enforced regardless of toggle state.

#### Scenario: Super Admin attempts to mutate a locked permission
- **WHEN** a client submits a request to disable `settings.access_control.manage` for `SUPER_ADMIN`, enable it for `ADMIN`/`USER`, or enable `settings.danger_zone.*` for `SUPER_ADMIN`
- **THEN** the UI renders the switch as disabled with a lock indicator and explanatory tooltip, and the server rejects any direct mutation attempt with a `PERMISSION_LOCKED` error

### Requirement: Parent-Child Permission Dependency Resolution
For any feature that declares a parent permission dependency in the registry, effective permission evaluation SHALL return `true` only when both the feature and all of its ancestors are enabled for the role, while preserving stored child toggle values.

#### Scenario: Disabling a parent feature effectively disables dependent child features
- **WHEN** a `SUPER_ADMIN` toggles `dashboard.overview.view` OFF for `USER` while `dashboard.charts.allocations_by_year` remains stored as ON
- **THEN** the UI marks dependent child toggles with a parent-dependency indicator, and server/client permission evaluation denies `dashboard.charts.allocations_by_year` for `USER` until `dashboard.overview.view` is re-enabled

### Requirement: Server-Side Permission Enforcement and Client Hydration
Every gated server function and HTTP API route SHALL enforce the caller's resolved permission server-side and return `403 Forbidden` when denied. Authenticated clients SHALL hydrate their resolved permission map so sidebars, action buttons, drawers, and chart sections hide or disable unauthorized controls, and direct URL navigation to a disabled route SHALL render a localized Access Denied state or redirect to a permitted route.

#### Scenario: Revoked permission immediately blocks server access
- **WHEN** a `SUPER_ADMIN` toggles `beneficiaries.delete` OFF for `ADMIN` and an `ADMIN` invokes single or bulk beneficiary deletion
- **THEN** the server rejects the request with `403 Forbidden` and the delete controls are hidden/disabled in the `ADMIN` UI

### Requirement: Immutable RBAC Audit Logging
Every RBAC toggle change and reset-to-defaults operation SHALL append an immutable entry to `audit_log` capturing the acting `SUPER_ADMIN`, action (`rbac.permission.updated` or `rbac.permissions.reset`), resource (`role_permission`), target identifier, and before/after metadata.

#### Scenario: Permission toggle is audited
- **WHEN** a `SUPER_ADMIN` toggles `beneficiaries.edit` from enabled to disabled for `USER`
- **THEN** an immutable `audit_log` row is inserted with `action = "rbac.permission.updated"`, `resource = "role_permission"`, `resource_id = "USER:beneficiaries.edit"`, and metadata recording `previousEnabled: true` and `newEnabled: false`

### Requirement: Organization-Scoped Authorization Guard
Server-side authorization guards SHALL combine RBAC permission checks with mandatory tenant scoping (`requireOrgScope`), deriving `organizationId` from the authenticated session for `ADMIN` and `USER` accounts and rejecting cross-organization access with `403 Forbidden`.

#### Scenario: Permitted Admin is still restricted to their own organization
- **WHEN** an `ADMIN` with `employees.edit` enabled invokes an update targeting an employee in another organization
- **THEN** `requireOrgScope` rejects the request with `403 Forbidden`

### Requirement: Export Feature Permissions
The RBAC registry SHALL include:
- `employees.export` (group `employees`, parent `employees.list.view`, defaults: `SUPER_ADMIN: true`, `ADMIN: true`, `USER: false`)
- `timesheets.export.own` (group `timesheets`, parent `timesheets.own.manage`, defaults: `SUPER_ADMIN: true`, `ADMIN: true`, `USER: true`)
- `timesheets.export.org` (group `timesheets`, parent `timesheets.review`, defaults: `SUPER_ADMIN: true`, `ADMIN: true`, `USER: false`)

#### Scenario: Default export permissions for USER role
- **WHEN** default RBAC permissions are resolved for `USER`
- **THEN** `timesheets.export.own` is enabled while `employees.export` and `timesheets.export.org` are disabled

### Requirement: Trash RBAC Permissions
The system SHALL define `trash.view`, `trash.restore`, and `trash.permanent_delete` under the `trash` permission group in `FEATURE_PERMISSION_REGISTRY`, with `SUPER_ADMIN` locked on and `ADMIN`/`USER` configurable.

#### Scenario: Permanent delete requires trash.permanent_delete
- **WHEN** a caller without `trash.permanent_delete` attempts an immediate or manual permanent delete
- **THEN** the server rejects the request with `403` (`FORBIDDEN_PERMISSION`).
