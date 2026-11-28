# Proposal

## Why

The `/dashboard` Overview page currently displays an empty placeholder shell. Per `ADR-009`, each role needs live PostgreSQL-aggregated analytics tailored to their operational scope: platform-wide metrics across all organizations for `SUPER_ADMIN`, organization-scoped headcount/project/timesheet analytics (plus an optional `My Work` toggle for Admin-as-Employee) for `ADMIN`, and personal projects, worked hours, work-type breakdown, and recent timesheets for `USER` employees.

## What Changes

- **Role-Based Dashboard Server Layer (`ADR-009`):**
  - Add shared Zod filter schemas (`src/features/dashboard/schemas.ts`) enforcing `dateFrom <= dateTo` and role-appropriate parameters (`organizationId`, `workType`, `projectId`).
  - Implement `src/server/repositories/dashboard.repository.ts` and `src/server/services/dashboard.service.ts` using live PostgreSQL aggregations over Tier-2 operational tables (`organization`, `employee`, `employee_role`, `project`, `timesheet`, `timesheet_entry`) with zero PII exposure and strict server-side role/tenant scoping.
  - Expose independent TanStack Start server functions (`src/features/dashboard/server.ts`) for each role's summary KPIs and chart widgets (`getDashboardContextFn`, `getSuperAdminDashboardFn`, `getOrgAdminDashboardFn`, `getEmployeeDashboardFn` — split into independent widget queries per `ADR-009` §4.2).
- **Role-Based Recharts Dashboard UI (`ADR-003`, `ADR-004`, `ADR-009`):**
  - Replace the empty `/dashboard` placeholder with `ADR-003`-compliant KPI strips, URL-driven filters (`dateFrom`, `dateTo`, `organizationId`, `view`), and Recharts visualizations themed with `--chart-1`..`--chart-5` for light and dark modes.
  - Support `Organization` | `My Work` segmented toggle when an `ADMIN` also holds an active `employee` profile (`ADR-007`).
  - Add skeleton loading states, role-specific `Empty` states with CTAs, and 100% trilingual parity in `dashboard.json` (`en`, `ta`, `si`).

### Out of Scope
- All Employees advanced table filtering & custom columns (`ADR-008` — follow-up change).
- PDF/Excel dashboard export (`ADR-012` — follow-up change).
- Unified `/trash` page (`ADR-017` — follow-up change).

## Capabilities

### New Capabilities
- `dashboard-analytics`: Role-based `/dashboard` analytics (`SUPER_ADMIN` platform-wide across all organizations, `ADMIN` organization-scoped with optional Admin-as-Employee `My Work` view, and `USER` personal projects, worked hours, work-type split, and recent timesheets) powered by independent server functions and Recharts visualizations.

## Impact

- **Server (`src/features/dashboard/`, `src/server/repositories/dashboard.repository.ts`, `src/server/services/dashboard.service.ts`):** New schemas, aggregate repository, role-scoped service, server functions, and unit tests.
- **UI & i18n (`src/routes/_app/dashboard.tsx`, `src/features/dashboard/components/`, `src/i18n/locales/{en,ta,si}/dashboard.json`):** Role-specific Recharts dashboards and trilingual labels.
- **Referenced ADRs:** `ADR-001`, `ADR-003`, `ADR-004`, `ADR-005`, `ADR-006`, `ADR-007`, `ADR-009`, `ADR-010`, `ADR-011`, `ADR-018`, `ADR-019`.
