# Inhouse Monitoring — ADR-011: Role-Based Access Control (RBAC) Configuration Dashboard

> Canonical architectural specification for a dynamic, toggle-driven Role-Based Access Control (RBAC) configuration dashboard covering every feature in Inhouse Monitoring, housed under `/settings/access-control` and restricted exclusively to `SUPER_ADMIN` accounts.
>
> **Builds on:** `ADR-001` (TanStack Start + Drizzle ORM + Neon PostgreSQL + Zod + Vitest), `ADR-003` (UI Design & Responsive Patterns), `ADR-004` (Trilingual i18n `en`/`ta`/`si`), `ADR-005` (Dashboard Shell & Navigation), `ADR-006` (Settings Architecture, 3-Tier Role Hierarchy & Immutable Audit Logging), `ADR-007` (Beneficiary Data Model), `ADR-008` (Beneficiaries Table), `ADR-009` (Dashboard Analytics & Charts), `ADR-010` (Beneficiary PII Encryption).
>
> **Extends:** `ADR-006` Section 2 (Settings Sidebar Structure) and Section 3 (Authorization Matrix) by replacing hardcoded per-feature role checks with a database-backed, toggle-configurable permission matrix while preserving non-bypassable hierarchy and anti-lockout invariants.

---

## 1. Purpose & Core Principles

Currently, authorization across Inhouse Monitoring is partially hardcoded: `ADR-006` gates `/settings/users` and `/settings/danger-zone` by role, while dashboard analytics (`ADR-009`) and beneficiary CRUD/attachments (`ADR-007`, `ADR-008`) allow any authenticated role (`requireAuth()`). As operational requirements grow, administrators need fine-grained control over which roles (`SUPER_ADMIN`, `ADMIN`, `USER`) can access each feature without code deployments.

### Core Guarantees
1. **Super Admin Exclusive Access (For Now):** Only `SUPER_ADMIN` accounts can view or modify the RBAC Configuration Dashboard. The navigation entry is completely hidden for `ADMIN` and `USER`, and all routes and server functions enforce `requireRole("SUPER_ADMIN")` (`403 Forbidden`).
2. **Complete Feature Coverage:** Every navigable view, analytics chart, CRUD operation, attachment endpoint, user-management action, and self-service setting is represented by a typed `FeatureKey` with an explicit boolean toggle per role.
3. **Server-Side Enforcement First (Never UI-Only):** Toggling a feature off hides/disables its UI entry points **and** blocks every backing TanStack Start server function, API route, and route `beforeLoad` guard with `403 Forbidden`.
4. **Fail-Closed & Default-Parity:** Unknown or unconfigured permission keys evaluate to `false`. Default seeded values match the application's existing `ADR-006`–`ADR-009` behavior so rollout introduces zero unintended lockouts.
5. **Immutable Safety Rails:** Critical anti-lockout and privilege-escalation invariants cannot be disabled via toggles and are enforced in both the UI (locked switches) and server-side services.

---

## 2. Settings Navigation & Dashboard Layout

### 2.1 Placement Under Settings (`ADR-006` Extension)
Add an **Access Control** section to the Settings Sidebar registry (`src/features/settings/navigation.ts`), visible exclusively to `SUPER_ADMIN`:

- **Section:** `Access Control` (`allowedRoles: ["SUPER_ADMIN"]`)
- **Item:** `Role Permissions` → `/settings/access-control` (`src/routes/_settings/settings.access-control.tsx`), icon: `ShieldCheck` (`lucide-react`).

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Top Bar (Same as Dashboard — ADR-005)                                   │
│ [≡] Inhouse Monitoring v0.1.0        [ Search... ]   [?] [Lang] [Theme] [User] │
├────────────────────┬────────────────────────────────────────────────────┤
│ Settings Sidebar   │ Role-Based Access Control  [Search] [Reset Defaults]│
│ ← Dashboard        │                                                    │
│                    │  Inner mini-sidebar | Single-open Accordions       │
│ Account            │  • Dashboard &      │                              │
│  • Profile         │    Analytics        │ Feature          SA   AD  US │
│  • Security        │  • Beneficiaries    │ ──────────────────────────── │
│                    │  • User Management  │ Overview & KPIs  [●]  [●] [●]│
│ Users (Admin+)     │  • Account &        │ Allocations/Yr   [●]  [●] [●]│
│  • All Users       │    Security         │ Geo Distribution [●]  [●] [○]│
│                    │  • Access Control   │ ...                          │
│ Access Control     │                     │                              │
│ (Super Admin Only) │                     │                              │
│  • Role Permissions│                     │                              │
│                    │                     │                              │
│ Danger Zone        │                     │                              │
│ (Admin & User)     │                     │                              │
│  • Deactivate &    │                     │                              │
│    Delete          │                     │                              │
└────────────────────┴────────────────────────────────────────────────────┘
```

### 2.2 UI Design & Interaction Patterns (`ADR-003`)
- **Consistent Layout:** Uses `SectionedSettingsLayout` (`src/features/settings/components/sectioned-settings-layout.tsx`) with inner mini-sidebar navigation by feature group and single-open `Accordion` sections.
- **Header Controls:**
  - **Quick Search Input:** Client-side filter matching localized feature names, descriptions, or feature keys across all groups.
  - **Reset to Defaults Button:** Secondary action button gated by the 2-step `ConfirmActionDialog` (`"This will restore default permissions for all roles."` → type `reset`).
- **Role Matrix Table (`shadcn/ui` `Table` + `Switch`):**
  - Columns: **Feature** (localized title, short description, optional parent-dependency indicator) | **Super Admin** | **Admin** | **User**.
  - Each cell renders a `Switch` (`src/components/ui/switch.tsx`) with an accessible `aria-label` (e.g., `"Toggle Beneficiaries: Delete for Admin"`).
  - **Immediate Persistence with Optimistic UI:** Toggling a switch immediately updates the UI optimistically, calls `updateRolePermissionFn`, locks only that specific `(role, featureKey)` cell while in flight to prevent race conditions, and rolls back with an error toast on failure.
  - **Locked Switches:** Immutable safety-rail cells render as `disabled` `Switch` controls paired with a subtle `Lock` icon and `Tooltip` explaining the governance rule.
  - **Parent-Disabled Visual State:** When a parent feature (e.g., `dashboard.overview.view`) is toggled OFF for a role, its dependent child toggles remain inspectable/configurable but display a muted visual cue (`"Requires Dashboard Overview"`) to make effective access unambiguous.
- **Mobile Responsiveness (`< md`):** On narrow viewports, feature rows stack into clean bordered rows showing the feature title/description above a 3-column labeled switch strip (`Super Admin`, `Admin`, `User`), avoiding horizontal table overflow.

---

## 3. Complete Application Feature Permission Registry

All permission keys are defined in a single typed, version-controlled registry (`src/features/permissions/registry.ts`). No ad-hoc string literals may be used in guards or UI checks.

### 3.1 Feature Catalog & Default Matrix

> Legend: **ON** = enabled by default, **OFF** = disabled by default, **LOCKED ON** / **LOCKED OFF** = immutable invariant enforced server-side.

| Group | `FeatureKey` | Parent Key | Backing Routes / Server Functions / APIs | `SUPER_ADMIN` | `ADMIN` | `USER` |
|---|---|---|---|---|---|---|
| **Dashboard & Analytics** | `dashboard.overview.view` | — | `/dashboard`, `getDashboardSummaryFn`, `getDashboardFilterOptionsFn` | ON | ON | ON |
| | `dashboard.charts.allocations_by_year` | `dashboard.overview.view` | `getAllocationsByYearFn` | ON | ON | ON |
| | `dashboard.charts.geographic_distribution` | `dashboard.overview.view` | `getGeographicDistributionFn` | ON | ON | ON |
| | `dashboard.charts.top_housing_schemes` | `dashboard.overview.view` | `getTopHousingSchemesFn` | ON | ON | ON |
| | `dashboard.charts.documentation_readiness` | `dashboard.overview.view` | `getDocumentationReadinessFn` | ON | ON | ON |
| | `dashboard.charts.household_demographics` | `dashboard.overview.view` | `getHouseholdDemographicsFn` | ON | ON | ON |
| | `dashboard.charts.registration_activity` | `dashboard.overview.view` | `getRegistrationActivityFn` | ON | ON | ON |
| **Beneficiaries** | `beneficiaries.list.view` | — | `/beneficiaries`, `listBeneficiariesFn`, `getBeneficiaryFilterOptionsFn` | ON | ON | ON |
| | `beneficiaries.details.view` | — | `/beneficiaries/$beneficiaryId`, `getBeneficiaryDetailsFn` | ON | ON | ON |
| | `beneficiaries.attachments.view` | `beneficiaries.details.view` | `GET /api/beneficiaries/attachments/$attachmentId`, image & proof drawers | ON | ON | ON |
| | `beneficiaries.create` | — | `/beneficiaries/new`, `createBeneficiaryFn` | ON | ON | ON |
| | `beneficiaries.edit` | `beneficiaries.details.view` | `/beneficiaries/$beneficiaryId?mode=edit`, `updateBeneficiaryFn` | ON | ON | ON |
| | `beneficiaries.delete` | `beneficiaries.list.view` | `deleteBeneficiaryFn` | ON | ON | ON |
| | `beneficiaries.bulk_delete` | `beneficiaries.delete` | `deleteBeneficiariesBulkFn` | ON | ON | ON |
| **User Management** | `users.list.view` | — | `/settings/users`, `listManageableUsersFn` | ON | ON | OFF |
| | `users.create` | `users.list.view` | `createManagedUserFn` | ON | ON | OFF |
| | `users.credentials.copy` | `users.list.view` | `getInactiveUserCredentialsFn` | ON | ON | OFF |
| | `users.status.manage` | `users.list.view` | `updateManagedUserStatusFn` | ON | ON | OFF |
| | `users.two_factor.reset` | `users.list.view` | `resetManagedUserTwoFactorFn` | ON | ON | OFF |
| | `users.delete` | `users.list.view` | `deleteManagedUserFn` | ON | ON | OFF |
| **Account & Security** | `settings.profile.edit` | — | `/settings/profile`, `updateOwnProfileFn` | ON | ON | ON |
| | `settings.email.change` | — | `verifyOwnEmailChangeFn`, `requestOwnEmailChangeFn`, `confirmOwnEmailChangeFn` | ON | ON | ON |
| | `settings.security.password_change` | — | `changeOwnPasswordFn` *(voluntary change in Settings)* | ON | ON | ON |
| | `settings.security.two_factor_disable` | — | `disableOwnTwoFactorFn` | ON | ON | ON |
| | `settings.security.sessions_manage` | — | `listOwnSessionsFn`, `listOwnPastActivityFn`, `revokeOwnSessionFn`, `revokeOtherSessionsFn` | ON | ON | ON |
| | `settings.danger_zone.deactivate` | — | `/settings/danger-zone`, `deactivateOwnAccountFn` | **LOCKED OFF** | ON | ON |
| | `settings.danger_zone.delete` | — | `/settings/danger-zone`, `deleteOwnAccountFn` | **LOCKED OFF** | ON | ON |
| **Access Control** | `settings.access_control.manage` | — | `/settings/access-control`, `getRbacMatrixFn`, `updateRolePermissionFn`, `resetRbacPermissionsFn` | **LOCKED ON** | **LOCKED OFF** | **LOCKED OFF** |

### 3.2 Immutable Governance & Safety Invariants
The following rules are enforced unconditionally in `src/server/permissions/rbac.ts` and cannot be overridden via the database or API:
1. **Super Admin Access Control Lock:** `(SUPER_ADMIN, settings.access_control.manage)` is permanently `true`; `(ADMIN, settings.access_control.manage)` and `(USER, settings.access_control.manage)` are permanently `false`. Attempting to mutate any locked cell returns `400 Bad Request` (`PERMISSION_LOCKED`).
2. **Super Admin Danger Zone Lock (`ADR-006`):** `(SUPER_ADMIN, settings.danger_zone.deactivate)` and `(SUPER_ADMIN, settings.danger_zone.delete)` are permanently `false`.
3. **Authentication & Mandatory Security Flows Exempt:** Login (`/login`), logout, initial 2FA setup (`/setup-2fa`), 2FA verification (`/verify-2fa`), viewing own read-only profile/security status, and mandatory first-login password change (`must_change_password === true`) are **never** gated by RBAC toggles.
4. **Hierarchy Non-Escalation (`ADR-006` §3):** Enabling `users.*` permissions for `ADMIN` or `USER` never bypasses `canCreateRole()`, `canManageUser()`, or `target.id !== session.user.id`. Specifically, `ADMIN` remains scoped strictly to managing `USER` accounts, and `USER` has no subordinate tier (`getVisibleUserRoles("USER") === []`) unless a future ADR introduces a lower tier.
5. **Parent-Child Effective Evaluation:** `isPermissionEffectivelyEnabled(policy, role, featureKey)` walks the `parentKey` chain and returns `true` **only** if `featureKey` and all of its ancestors are enabled for `role`.

---

## 4. Database Schema, Resolution & Caching

### 4.1 Drizzle Schema (`src/db/schema.ts`)
Add the `role_permission` table via an explicit Drizzle migration (`pnpm db:generate`):

```ts
export const rolePermission = pgTable(
	"role_permission",
	{
		role: userRoleEnum("role").notNull(),
		featureKey: text("feature_key").notNull(),
		enabled: boolean("enabled").notNull(),
		updatedBy: text("updated_by").references(() => user.id, {
			onDelete: "set null",
		}),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [
		primaryKey({ columns: [table.role, table.featureKey] }),
		index("rolePermission_role_idx").on(table.role),
	],
);
```

### 4.2 Policy Resolution Order
For any `(role, featureKey)` lookup:
1. **Validate Key:** If `featureKey` is not in `FEATURE_PERMISSION_REGISTRY`, return `false` (fail-closed).
2. **Check Immutable Lock:** If the registry marks `(role, featureKey)` as `LOCKED_ON` → return `true`; if `LOCKED_OFF` → return `false`.
3. **Resolve Stored Value:** Read from `role_permission` for `(role, featureKey)`. If no row exists yet (e.g., a newly shipped feature before re-seeding), fall back to the registry's `defaultEnabled[role]`.
4. **Resolve Ancestors:** If the feature defines `parentKey`, recursively require `resolvePermission(role, parentKey) === true`.

### 4.3 Caching & Propagation
- **Server-Side Cache (`src/server/permissions/rbac.ts`):** Maintain a lightweight per-process in-memory cache of the full `role_permission` table with a **15-second TTL**. Mutations (`updateRolePermission`, `resetRbacPermissions`) immediately invalidate the local cache so the acting `SUPER_ADMIN` sees changes instantaneously, while other serverless instances converge within ≤ 15 seconds.
- **Client-Side Permission Hydration:**
  - Expose `getMyPermissionsFn` (`GET`, requires `requireAuth()`) returning `{ role, permissions: Record<FeatureKey, boolean> }` (already resolved with parent dependencies and locks).
  - Load `permissions` in `_app.tsx` and `_settings.tsx` `beforeLoad` alongside `session` (or via a shared query `["permissions", "me"]` with `staleTime: 30_000` and `refetchOnWindowFocus: true`) so `AppSidebar`, `SettingsSidebar`, and page action buttons render accurately without flash.
  - When `SUPER_ADMIN` updates or resets permissions, invalidate `["permissions"]` in TanStack Query immediately.

---

## 5. Server-Side Enforcement & Client Integration

### 5.1 Layered Architecture

```text
Browser (Sidebar / Route / Page Actions / RBAC Dashboard)
        │  usePermissions().can("beneficiaries.delete")  ◄── UI gating only
        ▼
Route beforeLoad (_app/*, _settings/*)
        │  Redirects or renders AccessDenied if !permissions[key]
        ▼
TanStack Start Server Function / API Route
        │  requirePermission(featureKey)  ◄── AUTHORITATIVE ENFORCEMENT
        ▼
Domain Service (dashboard / beneficiary / user-management / settings / rbac)
        │  Business logic + hierarchy invariants + immutable audit_log
        ▼
Repository & RBAC Cache (src/server/repositories/rbac.repository.ts)
        │  Drizzle ORM → Neon PostgreSQL (role_permission)
```

### 5.2 Authorization Guard (`src/server/auth/guards.ts`)
Add a first-class permission guard alongside `requireAuth()` and `requireRole()`:

```ts
export async function requirePermission(
	featureKey: FeatureKey,
): Promise<AuthSession> {
	const session = await requireAuth();
	const allowed = await hasRolePermission(session.user.role, featureKey);

	if (!allowed) {
		throw new AuthError("FORBIDDEN_PERMISSION", 403);
	}

	return session;
}
```

### 5.3 Server Functions for RBAC Management (`src/features/permissions/server.ts`)
All RBAC management server functions enforce `requireRole("SUPER_ADMIN")` and validate inputs with Zod:
1. `getMyPermissionsFn` (`GET`) — Authenticated user's resolved `Record<FeatureKey, boolean>` (`requireAuth()`).
2. `getRbacMatrixFn` (`GET`) — Full matrix for all 3 roles + lock metadata + `updatedAt` timestamps (`requireRole("SUPER_ADMIN")`).
3. `updateRolePermissionFn` (`POST`) — Input: `{ role: UserRole, featureKey: FeatureKey, enabled: boolean }`. Rejects locked cells, upserts `role_permission`, invalidates cache, and writes an `audit_log` entry (`requireRole("SUPER_ADMIN")`).
4. `resetRbacPermissionsFn` (`POST`) — Optional `{ groupId?: PermissionGroupId }`. Restores `role_permission` rows to `DEFAULT_ROLE_PERMISSIONS` inside a transaction, invalidates cache, and writes an `audit_log` entry (`requireRole("SUPER_ADMIN")`).

### 5.4 Retrofitting Existing Endpoints & Routes
- **Dashboard (`src/server/services/dashboard.service.ts`):** Guard summary/filter options with `dashboard.overview.view` and each of the 6 chart services with its respective `dashboard.charts.*` key. In `OverviewCharts`, hide chart cards for which `can("dashboard.charts.*")` is `false`.
- **Beneficiaries (`src/server/services/beneficiary.service.ts` & `src/routes/api/beneficiaries.attachments.$attachmentId.ts`):** Guard list, details, attachment download, create, update, single delete, and bulk delete with their corresponding `beneficiaries.*` keys. Hide/disable corresponding sidebar links, table row actions, bulk-delete bar, edit mode button, and attachment drawers in the UI.
- **User Management (`src/server/services/user-management.service.ts`):** Guard list, create, copy credentials, suspend/reactivate, reset 2FA, and delete with `users.*` keys while retaining `canCreateRole()`, `canManageUser()`, and non-self checks.
- **Account & Security (`src/server/services/settings.service.ts`):** Guard profile update, email change, voluntary password change (bypassing the toggle when `user.mustChangePassword === true`), 2FA disable, session management, and Danger Zone actions with `settings.*` keys.
- **Navigation & Fallback UX:**
  - `getNavItemsForRole` (`src/features/dashboard/navigation.ts`) and `getSettingsSectionsForRole` (`src/features/settings/navigation.ts`) accept the resolved `permissions` map so disabled routes disappear from both sidebars.
  - Direct navigation to a route whose permission is disabled renders a clean `403 Access Denied` state (using `shadcn/ui` `Empty`) or redirects to the first permitted route when landing on `/`.

---

## 6. Audit Logging & Internationalization

### 6.1 Immutable Audit Trail (`ADR-001` §16, `ADR-006`)
Every RBAC configuration change appends an immutable `audit_log` record:
- **Single Toggle:**
  - `action`: `"rbac.permission.updated"`
  - `resource`: `"role_permission"`
  - `resourceId`: `"${role}:${featureKey}"`
  - `metadata`: `{ role, featureKey, previousEnabled, newEnabled }`
- **Reset to Defaults:**
  - `action`: `"rbac.permissions.reset"`
  - `resource`: `"role_permission"`
  - `resourceId`: `groupId ?? "all"`
  - `metadata`: `{ scope: groupId ?? "all", changedCount }`

### 6.2 Internationalization (`ADR-004`)
- Add an `accessControl` namespace section inside `src/i18n/locales/{en,ta,si}/settings.json` covering:
  - Sidebar section & item labels (`nav.sections.accessControl`, `nav.items.rolePermissions`).
  - Page title, search placeholder, reset button, confirmation dialog copy, and toast messages.
  - Localized group headings, feature titles, feature descriptions, role column headers, locked-switch tooltips, parent-dependency badges, and `Access Denied` empty-state copy.
- Maintain **100% key parity** across English (`en`), Tamil (`ta`), and Sinhala (`si`).

---

## 7. Verification & Automated Testing (`Vitest`)

Implementation of `ADR-011` MUST include automated unit and integration tests covering:
1. **Registry Completeness:** Every `FeatureKey` defines valid metadata, group membership, optional valid `parentKey` (acyclic), and explicit defaults for `SUPER_ADMIN`, `ADMIN`, and `USER`.
2. **Fail-Closed Evaluation:** Unknown feature keys resolve to `false`.
3. **Immutable Lock Enforcement:** Attempting to disable `(SUPER_ADMIN, settings.access_control.manage)`, enable `settings.access_control.manage` for `ADMIN`/`USER`, or enable `settings.danger_zone.*` for `SUPER_ADMIN` throws `PERMISSION_LOCKED`.
4. **Parent-Child Resolution:** Disabling a parent feature (e.g., `dashboard.overview.view` or `beneficiaries.list.view`) causes child features to evaluate to `false` without erasing child toggle rows.
5. **Super Admin Exclusive Access:** `ADMIN` and `USER` sessions calling `getRbacMatrixFn`, `updateRolePermissionFn`, or `resetRbacPermissionsFn` receive `403 Forbidden`.
6. **Live Server-Side Enforcement:** Toggling `beneficiaries.delete` OFF for `ADMIN` causes `deleteBeneficiary()` to throw `403 Forbidden`; toggling it back ON restores access.
7. **Audit Trail Integrity:** Every toggle mutation and reset operation writes an accurate `audit_log` entry with before/after values.

---

## 8. AI Agent Rules

AI coding agents implementing or extending `ADR-011` MUST:
1. Restrict `/settings/access-control` and all RBAC management server functions strictly to `SUPER_ADMIN` (`requireRole("SUPER_ADMIN")`), hiding the Settings sidebar entry for `ADMIN` and `USER`.
2. Keep `src/features/permissions/registry.ts` as the single source of truth for all `FeatureKey` values, group mappings, parent dependencies, defaults, and immutable locks — whenever a new feature is added to the application, register its `FeatureKey` here and guard its server functions with `requirePermission()`.
3. Enforce permissions server-side via `requirePermission(featureKey)` across all services and API routes (never UI-only), while preserving `ADR-006` hierarchy and anti-lockout invariants.
4. Persist overrides in PostgreSQL (`role_permission`) via an explicit Drizzle migration (`pnpm db:generate`), invalidate the server permission cache on mutation, and record immutable `audit_log` entries for every change.
5. Follow `ADR-003` (`SectionedSettingsLayout`, `Table`, `Switch`, `ConfirmActionDialog`, mobile responsiveness) and maintain 100% trilingual key parity (`en`, `ta`, `si`) in `settings.json`.
