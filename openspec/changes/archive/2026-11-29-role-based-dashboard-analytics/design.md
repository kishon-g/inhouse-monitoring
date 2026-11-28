# Design

## Context
See `proposal.md`. All Tier-2 operational tables (`organization`, `employee`, `employee_role`, `project`, `timesheet`, `timesheet_entry`) and composite indexes already exist in PostgreSQL (`v0.2.0`), and Recharts (`recharts` v3) is installed.

## Goals / Non-Goals
**Goals:** Live PostgreSQL aggregate queries per role, independent TanStack Query widget hooks, strict server-side role & tenant enforcement, `ADR-003` visual restraint, `--chart-1`..`--chart-5` theme tokens, and 100% trilingual `dashboard.json` parity.
**Non-Goals:** Adding new DB tables or exporting dashboard charts as PDF/CSV.

## Decisions
1. **Independent Widget Server Functions (`ADR-009` §4.2):** Expose focused server functions (`getDashboardContextFn`, `getSuperAdminSummaryFn`, `getSuperAdminChartsFn`, `getOrgAdminSummaryFn`, `getOrgAdminChartsFn`, `getEmployeeSummaryFn`, `getEmployeeChartsFn`) so KPI strips and chart groups load independently with individual `Skeleton` placeholders and error resilience.
2. **Zero PII in Analytics Payloads:** All queries aggregate exclusively over Tier-2 operational columns (`organization.name`, `employee.department`, `employee_role.name`, `project.name`, `timesheet.status`, `timesheet_entry.work_type`, `duration_minutes`, `work_date`), requiring zero `ADR-010` decryption and never returning employee PII.
3. **URL-Driven Search Params:** Validate `view` (`org` | `personal`), `organizationId`, `dateFrom`, and `dateTo` via TanStack Router `validateSearch` so dashboard filters persist across refreshes and shareable links.

## Risks / Trade-offs
- **[Risk] Empty database shows blank charts** → **Mitigation:** Render clean centered `shadcn/ui` `Empty` states with role-specific CTAs (`/organizations`, `/employees/new`, `/timesheets`) when zero records exist.
