# Inhouse Monitoring — ADR-019: Organization Project Management & Employee Assignments

> Canonical architectural specification for organization-scoped project creation, structured project team assignments (`PM`, `Tech Lead`, `Developers`, `Designers`, `QAs`), tenant-isolated access control, timesheet & dashboard integration, PostgreSQL schema, and UI/UX workflows.
>
> **Builds on:** `ADR-001` (Drizzle + Neon + Zod + React Hook Form + TanStack Table), `ADR-003` (UI Restraint & Mobile Responsiveness), `ADR-004` (Trilingual i18n `en`/`ta`/`si`), `ADR-005` (Dashboard Shell & Sidebar), `ADR-006` (RBAC & Audit Logging), `ADR-007` (Multi-Organization, Employee & Timesheet Data Model), `ADR-008` (Table & Filtering Patterns), `ADR-009` (Role-Based Dashboard Analytics), `ADR-016` (Audit Log Viewer).

---

## 1. Purpose & Scope

Organization `ADMIN`s need to create and manage **Projects** within their own organization and assign their organization's employees to clearly defined project roles (**PM**, **Tech Lead**, **Developers**, **Designers**, and **QAs**).

Establishing first-class `project` and `project_member` records enables:
1. **Structured Team Ownership:** Every project explicitly tracks its Project Manager, Tech Lead, Developers, Designers, and QAs.
2. **Strict Tenant Isolation:** Projects and all assigned employees are strictly scoped to a single `organization_id`. An `ADMIN` can only create projects in their own organization and can only assign employees belonging to that same organization.
3. **Accurate Timesheet Logging (`ADR-007`):** Employees log timesheet entries against real assigned projects (`project_id`) rather than error-prone free-text strings.
4. **Reliable Analytics (`ADR-009`):** Both Organization `ADMIN` and Employee (`USER`) dashboards aggregate worked hours accurately by project.

---

## 2. Project Form & Field Specification

### Section 1: Project Details
| Field | Key | Type / Format | Min / Max Length & Validation Rules | Optionality |
|---|---|---|---|---|
| Project Code | `projectCode` | `text` | Min **2**, Max **32** chars; auto-generated per org (`PRJ-0001`) or custom; unique per `organization_id` | **Required** (auto-default) |
| Project Name | `name` | `text` | Min **2**, Max **150** chars; trimmed; unique per `organization_id` | **Required** |
| Description | `description` | `text` | Min **2**, Max **2000** chars; trimmed | **Required** |
| Start Date | `startDate` | `date` (`YYYY-MM-DD`) | Valid date | **Required** |
| End Date | `endDate` | `date` (`YYYY-MM-DD`) | Valid date; must be `>= startDate` | **Required** |
| Status | `status` | `enum` | `PLANNED`, `ACTIVE`, `ON_HOLD`, `COMPLETED`, `CANCELLED` | **Required** (default `ACTIVE`) |

### Section 2: Project Team Assignments
All employee selectors are populated exclusively from **active employees in the project's `organization_id`** (including `ADMIN`s who also have an employee profile per `ADR-007`).

| Role Field | `project_role` Enum | Selection Type | Validation Rules | Optionality |
|---|---|---|---|---|
| **Project Manager (PM)** | `PM` | Single or Multi-select Employee | At least **1** active employee from same `organization_id` | **Required** |
| **Tech Lead** | `TECH_LEAD` | Single or Multi-select Employee | At least **1** active employee from same `organization_id` | **Required** |
| **Developers (Devs)** | `DEV` | Multi-select Employees | At least **1** active employee from same `organization_id` | **Required** |
| **Designers** | `DESIGNER` | Multi-select Employees | At least **1** active employee from same `organization_id` | **Required** |
| **QAs** | `QA` | Multi-select Employees | At least **1** active employee from same `organization_id` | **Required** |

> **Multi-Hat & Multi-Project Support:** An employee may belong to multiple projects concurrently, and within a small team the same employee may hold more than one `project_role` on the same project if needed (enforced via composite unique index `(project_id, employee_id, project_role)`).

---

## 3. Database Schema Architecture (`src/db/schema.ts`)

### 3.1 `project` Table
- `id` (`text`, primary key)
- `organization_id` (`text`, not null, FK → `organization.id`, `onDelete: "cascade"`, indexed)
- `project_code` (`text`, not null) — unique per `(organization_id, project_code)`
- `name` (`text`, not null) — unique per `(organization_id, name)`
- `description` (`text`, not null)
- `start_date` (`date`, not null)
- `end_date` (`date`, not null)
- `status` (`project_status` pgEnum: `PLANNED`, `ACTIVE`, `ON_HOLD`, `COMPLETED`, `CANCELLED`, not null, default `"ACTIVE"`)
- `deleted_at` (`timestamp`, nullable, indexed)
- `deleted_by` (`text`, nullable, FK → `user.id`, `onDelete: "set null"`)
- `created_by` (`text`, nullable, FK → `user.id`, `onDelete: "set null"`)
- `updated_by` (`text`, nullable, FK → `user.id`, `onDelete: "set null"`)
- `created_at` (`timestamp`, defaultNow, not null)
- `updated_at` (`timestamp`, defaultNow, not null)
- **Indexes:**
  - Unique: `(organization_id, project_code)`
  - Unique: `(organization_id, name)`
  - Composite: `(organization_id, status, start_date)`

### 3.2 `project_member` Table
- `id` (`text`, primary key)
- `organization_id` (`text`, not null, FK → `organization.id`, `onDelete: "cascade"`, indexed)
- `project_id` (`text`, not null, FK → `project.id`, `onDelete: "cascade"`, indexed)
- `employee_id` (`text`, not null, FK → `employee.id`, `onDelete: "cascade"`, indexed)
- `project_role` (`project_member_role` pgEnum: `PM`, `TECH_LEAD`, `DEV`, `DESIGNER`, `QA`, not null)
- `assigned_by` (`text`, nullable, FK → `user.id`, `onDelete: "set null"`)
- `assigned_at` (`timestamp`, defaultNow, not null)
- **Indexes:**
  - Unique: `(project_id, employee_id, project_role)`
  - Composite: `(organization_id, employee_id)` — fast lookup of all projects assigned to an employee
  - Composite: `(project_id, project_role)` — fast role-grouped team listing

### 3.3 Integration with `timesheet_entry` (`ADR-007`)
- `timesheet_entry` references `project_id` (`text`, not null, FK → `project.id`, `onDelete: "restrict"`, indexed) alongside its `organization_id`.
- When submitting or editing a timesheet, the employee selects from **projects in their organization to which they are assigned** (with server-side validation verifying `project.organization_id === session.user.organizationId` and active membership in `project_member`).

---

## 4. Authorization, Tenant Isolation & Audit Rules

### 4.1 Role Access Matrix
| Capability | `SUPER_ADMIN` | Organization `ADMIN` | `USER` (Employee) |
|---|---|---|---|
| Create / Edit / Archive Projects | Any organization | **Own organization only** | No (`403 Forbidden`) |
| Assign / Remove Project Members (`PM`, `TECH_LEAD`, `DEV`, `DESIGNER`, `QA`) | Any organization | **Own organization only** | No (`403 Forbidden`) |
| View All Organization Projects | All organizations | **Own organization only** | Assigned projects only |
| Log Timesheet Against Project | If assigned / override | If also an Employee & assigned | Assigned projects only |

### 4.2 Server-Side Validation Invariants
1. **Strict Organization Scoping:** For `ADMIN` and `USER`, `organizationId` is always derived from `session.user.organizationId`—never from client request payloads.
2. **Same-Tenant Member Verification:** Before inserting or updating `project_member` rows, the server verifies that **every** `employeeId` exists, is not soft-deleted, and has `employee.organization_id === project.organization_id`. Any cross-organization employee ID rejects the entire transaction with `403 Forbidden`.
3. **Date Range Validation:** `endDate >= startDate` enforced in shared Zod schemas and server services.
4. **Role Completeness Validation:** Creating/updating a project requires at least one employee assigned for each required role (`PM`, `TECH_LEAD`, `DEV`, `DESIGNER`, `QA`).

### 4.3 Immutable Audit Logging (`ADR-016`)
Record the following actions in `audit_log` (zero plaintext PII):
- `project.created` (`{ organizationId, projectCode, status, memberCountsByRole }`)
- `project.updated` (`{ organizationId, projectCode, changedFields }`)
- `project.members.updated` (`{ organizationId, projectCode, addedCount, removedCount }`)
- `project.status_changed` (`{ organizationId, projectCode, fromStatus, toStatus }`)
- `project.deleted` / `project.trashed`

---

## 5. UI/UX & Internationalization (`ADR-003`, `ADR-004`, `ADR-005`, `ADR-008`)

1. **Sidebar Navigation:** Add **Projects** (`/projects`) to the Dashboard Sidebar (`AppSidebar`):
   - `SUPER_ADMIN`: All Projects (with Organization filter).
   - `ADMIN`: Organization Projects + **New Project** CTA (`/projects/new`).
   - `USER`: **My Projects** (read-only list of assigned projects with role badge, dates, team roster, and quick **Log Time** link).
2. **Projects Data Table (`/projects`):** Reuses the `ADR-008` table pattern (fixed header/toolbar/pagination, search across `projectCode`, `name`, `description`, and assigned member names; right-side filter drawer for `Organization` [`SUPER_ADMIN` only], `Status`, and `Team Member`).
   - Columns: **Project Code**, **Project Name**, **Organization** (`SUPER_ADMIN` only), **Status**, **Start Date**, **End Date**, **PM**, **Tech Lead**, **Team Size** (with expandable/drawer roster grouped by `PM`, `Tech Lead`, `Devs`, `Designers`, `QAs`), **Actions** (View / Edit / Delete).
3. **Project Form (`/projects/new` & `/projects/$projectId`):** Clean 2-section form (Project Details + Team Assignments with searchable multi-select employee comboboxes displaying Avatar + Full Name + Employee Role) following `ADR-003` restraint.
4. **Internationalization (`ADR-004`):** All labels, project statuses, project role labels (`PM`, `Tech Lead`, `Developer`, `Designer`, `QA`), validation errors, and toasts live in `src/i18n/locales/{en,ta,si}/projects.json` with 100% key parity across English, Tamil, and Sinhala.

---

## 6. AI Agent Rules

AI coding agents implementing or modifying project management MUST:
1. Enforce strict `organization_id` isolation on all `project` and `project_member` queries and mutations, verifying every assigned `employee_id` belongs to the same organization.
2. Require `name`, `description`, `startDate`, `endDate` (`>= startDate`), and assignments for `PM`, `TECH_LEAD`, `DEV`, `DESIGNER`, and `QA` via shared Zod schemas on both client and server.
3. Update `project` + `project_member` changes transactionally and record immutable `audit_log` entries.
4. Wire `timesheet_entry.project_id` to `project.id` so employees only log time against assigned projects in their organization and `ADR-009` dashboards aggregate hours cleanly by project.
5. Maintain 100% trilingual key parity (`en`, `ta`, `si`) in `projects.json`.
