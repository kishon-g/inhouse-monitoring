# Proposal

## Why

Inhouse Monitoring's timesheet workflow (`ADR-007`) requires employees to log daily work entries against real organization projects (`timesheet_entry.project_id`), and `ADR-019` specifies organization-scoped project creation with structured team assignments (**PM**, **Tech Lead**, **Developers**, **Designers**, and **QAs**). Although the `project` and `project_member` database tables were migrated in `v0.2.0`, no server layer, RBAC permissions, or UI exist yet to create projects or assign employees.

## What Changes

- **Project Management Server Layer (`ADR-019`):**
  - Implement Zod schemas (`src/features/projects/schemas.ts`), repository (`project.repository.ts`), service (`project.service.ts`), and TanStack Start server functions (`src/features/projects/server.ts`).
  - Enforce required fields (`name`, `description`, `startDate`, `endDate >= startDate`, `status`, auto-generated per-org `PRJ-0001` code) and required team assignments (`PM`, `TECH_LEAD`, `DEV`, `DESIGNER`, `QA` — each requiring at least 1 active employee from the same `organization_id`).
  - Enforce strict `organization_id` tenant isolation (`requireConcreteOrgScope`), rejecting cross-organization employee assignments with `403 Forbidden`, and append immutable `audit_log` entries (`project.created`, `project.updated`, `project.trashed`).
- **RBAC & Navigation (`ADR-005`, `ADR-011`):**
  - Register `projects.view` and `projects.manage` in `src/features/permissions/registry.ts` and add **Projects** (`/projects`) to the Dashboard Sidebar.
- **UI & Trilingual i18n (`ADR-003`, `ADR-004`):**
  - Add `/projects` (organization project directory for `ADMIN`/`SUPER_ADMIN`, assigned projects view for `USER`) and `/projects/new` (2-section project details & team assignment form).
  - Add `projects.json` with 100% key parity across `en`, `ta`, and `si`.

### Out of Scope
- Role-based `/dashboard` project hours charts (`ADR-009` — follow-up change).
- Unified `/trash` restore UI for deleted projects (`ADR-017` — follow-up change; soft-delete is performed via `deleted_at`/`deleted_by`).

## Capabilities

### New Capabilities
- `projects`: Organization-scoped project lifecycle (`project`) and structured team assignments (`project_member` for `PM`, `TECH_LEAD`, `DEV`, `DESIGNER`, `QA`) with strict same-tenant enforcement and trilingual UI.

## Impact

- **Server (`src/server/`, `src/features/projects/`):** New schemas, repository, service, server functions, and unit tests.
- **RBAC (`src/features/permissions/registry.ts`, `settings.access-control.tsx`):** New `projects` permission group (`projects.view`, `projects.manage`).
- **UI & i18n (`src/routes/_app/projects*.tsx`, `src/i18n/`):** New routes, sidebar navigation item, and `en`/`ta`/`si` `projects.json`.
- **Referenced ADRs:** `ADR-001`, `ADR-003`, `ADR-004`, `ADR-005`, `ADR-006`, `ADR-007`, `ADR-011`, `ADR-016`, `ADR-018`, `ADR-019`.
