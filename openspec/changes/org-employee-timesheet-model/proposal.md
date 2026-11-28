# Proposal

## Why

Inhouse Monitoring is a multi-organization employee management and timesheet tracking platform, but the current codebase only implements authentication, RBAC, settings, audit logging, and i18n scaffolding—none of the core domain tables, tenant isolation guards, employee management flows, or timesheet workflows exist yet. Implementing the foundational architecture defined in `ADR-007` (aligned with `ADR-001`–`ADR-006`, `ADR-008`, `ADR-010`, `ADR-011`, `ADR-016`, `ADR-017`, and `ADR-019`) establishes the multi-tenant data model, encryption boundary, and core CRUD/submission workflows that all downstream features (employee table filtering, project management UI, role-based dashboards, exports, and unified Trash) depend on.

## What Changes

- **Multi-Organization Tenancy (`ADR-007`):**
  - Introduce the `organization` table (`id`, `name`, `slug`, `logo_storage_key`, `industry`, contact metadata, `timezone`, `status`, soft-delete & audit columns) and add nullable `user.organization_id` FK (`NULL` for platform `SUPER_ADMIN`, required for `ADMIN` and `USER`).
  - Add server-side tenant isolation guards (`requireOrgScope`) so `ADMIN` and `USER` callers are unconditionally scoped to `session.user.organizationId`, while `SUPER_ADMIN` can view and manage all organizations and provision organization `ADMIN` accounts.
- **Hierarchical Employee Roles & Employee Management (`ADR-007`, `ADR-010`, `ADR-017`):**
  - Introduce `employee_role` (per-organization acyclic role tree with `parent_role_id`, `hierarchy_level`, and `can_approve_timesheets`), `employee` (1:1 optional link to `user.id` supporting **Admin-as-Employee**, per-org unique `employee_code` e.g. `EMP-0001`, avatar, identity, contact, emergency contact, employment metadata, reporting `manager_employee_id`, and soft-delete columns), and `employee_attachment` (private R2/Neon Object Storage with SVG/executable blocking).
  - Implement repository-boundary AES-256-GCM encryption with tenant/record AAD (`inhouse-monitoring:v1:{organizationId}:{table}:{column}:{recordId}`), HKDF-SHA256 subkeys (`EMPLOYEE_ENCRYPTION_KEYS`), and HMAC-SHA256 blind indexes (`national_id_hash`, `primary_phone_hash`) per `ADR-010`.
  - Build the sectioned accordion Employee registration/profile form (`/employees/new`, `/employees/$employeeId`) and Organization/Role management flows with trilingual i18n (`en`, `ta`, `si`).
- **Timesheet Submission & Approval Workflow (`ADR-007`, `ADR-019`):**
  - Introduce `project` and `project_member` schema tables (`ADR-019` schema foundation so `timesheet_entry.project_id` FK is valid from day one), plus `timesheet` (`DRAFT`, `SUBMITTED`, `APPROVED`, `REJECTED`, `total_minutes`) and `timesheet_entry` requiring all 6 fields (`work_date`, `from_time`, `to_time`, `project_id`, `work_type`, `description`) with derived `duration_minutes` and non-overlapping same-day validation.
  - Build employee timesheet submission and manager/admin review flows (blocking self-approval and cross-tenant access).
- **RBAC & Audit Logging Extensions (`ADR-006`, `ADR-011`, `ADR-016`):**
  - Register typed `FeatureKey` permissions for organizations, employee roles, employees, and timesheets in `src/features/permissions/registry.ts`.
  - Record immutable zero-PII audit log entries for all organization, role, employee, attachment, and timesheet mutations.

### Out of Scope
- Full `/employees` advanced Data Table, Search Bar, Filter Drawer, and Custom Columns UI (`ADR-008` — follow-up change).
- Role-based `/dashboard` analytics charts & Recharts widgets (`ADR-009` — follow-up change).
- Full `/projects` management UI, project table, and team assignment screens (`ADR-019` — follow-up change; only the `project` / `project_member` schema tables needed for `timesheet_entry.project_id` FK integrity are included here).
- PDF & Excel export adapters for Employees and Timesheets (`ADR-012` — follow-up change).
- Unified `/trash` UI page and 30-day Vercel Cron automated purge job (`ADR-017` — follow-up change; `deleted_at` / `deleted_by` columns and `isNull(deletedAt)` active filtering are included in the schema and repositories now).

## Capabilities

### New Capabilities
- `organizations`: Multi-organization tenancy (`organization` table), platform `SUPER_ADMIN` organization CRUD and `ADMIN` provisioning, and strict `organization_id` server-side tenant isolation.
- `employees`: Organization-scoped employee profiles, Admin-as-Employee 1:1 `user_id` linking, per-organization hierarchical `employee_role` tree, private attachment storage, AES-256-GCM PII encryption (`ADR-010`), and sectioned accordion employee forms.
- `timesheets`: Period-based timesheet submission and daily entry logging (requiring Date, From Time, To Time, Project, Type of Work, and Description), derived durations, non-overlapping validation, and hierarchy-aware approval workflow.

### Modified Capabilities
- `rbac`: Extend the typed RBAC permission registry (`src/features/permissions/registry.ts`) with `organizations.*`, `employees.*`, and `timesheets.*` feature keys and enforce organization-scoped authorization guards.

## Impact

- **Database (`src/db/schema.ts` & `drizzle/`):** Additive tables (`organization`, `employee_role`, `employee`, `employee_attachment`, `project`, `project_member`, `timesheet`, `timesheet_entry`), enums, composite indexes, and nullable `user.organization_id` FK via an explicit Drizzle migration.
- **Environment (`src/lib/env.ts`, `.env.example`):** Add `EMPLOYEE_ENCRYPTION_KEYS` and `EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID` validation for `ADR-010`.
- **Server Layer (`src/server/`):** New crypto (`employee-cipher.ts`, `key-provider.ts`), tenant guard (`requireOrgScope`), repositories, and services for organizations, employee roles, employees, and timesheets.
- **UI & Routes (`src/routes/_app/`, `src/features/`):** New routes and trilingual i18n bundles (`organizations.json`, `employees.json`, `timesheets.json`) across `en`, `ta`, and `si`.
- **Referenced ADRs:** `ADR-001`, `ADR-002`, `ADR-003`, `ADR-004`, `ADR-005`, `ADR-006`, `ADR-007`, `ADR-008`, `ADR-010`, `ADR-011`, `ADR-016`, `ADR-017`, `ADR-019`.
