# dashboard-analytics Specification

## Purpose
TBD - created by archiving change role-based-dashboard-analytics. Update Purpose after archive.

## Requirements

### Requirement: Super Admin Platform-Wide Organization Dashboard
Authenticated `SUPER_ADMIN` accounts SHALL receive a platform-wide `/dashboard` showing summary KPIs (total organizations, active employees, total logged hours, timesheet approval rate) and Recharts visualizations across all organizations, with optional `organizationId` and date-range (`dateFrom <= dateTo`) URL filtering.

#### Scenario: Super Admin views cross-organization analytics
- **WHEN** an authenticated `SUPER_ADMIN` opens `/dashboard`
- **THEN** the server aggregates active organizations, employees, logged hours, work-type breakdown, and timesheet statuses across all organizations and renders the Super Admin KPI strip and charts

#### Scenario: Non-Super-Admin attempts to call Super Admin analytics endpoint
- **WHEN** an `ADMIN` or `USER` invokes a `SUPER_ADMIN`-only dashboard server function
- **THEN** the server rejects the request with `403 Forbidden`

### Requirement: Organization Admin Scoped Dashboard with Admin-as-Employee Toggle
Authenticated `ADMIN` accounts SHALL receive a `/dashboard` unconditionally scoped server-side to `session.user.organizationId`, displaying organization headcount, logged hours, pending timesheet approvals, active projects, and Recharts breakdowns by project, work type, department/role, and timesheet status. When the `ADMIN` has a linked `employee` profile, the UI SHALL offer an `Organization` | `My Work` toggle.

#### Scenario: Admin views organization-scoped analytics
- **WHEN** an authenticated `ADMIN` opens `/dashboard`
- **THEN** all KPIs and charts reflect only `session.user.organizationId`, ignoring any client-supplied `organizationId`

#### Scenario: Admin-as-Employee toggles to personal My Work dashboard
- **WHEN** an `ADMIN` with a linked `employee` record switches the view toggle to `My Work`
- **THEN** `/dashboard` displays their personal projects, worked hours vs. target, work-type split, and recent timesheets

### Requirement: Employee Personal Projects and Worked Hours Dashboard
Authenticated `USER` employees SHALL receive a `/dashboard` unconditionally scoped server-side to `session.user.organizationId` and their own `employee.id`, displaying worked hours vs. weekly target, active projects worked on, average daily hours, current timesheet status, worked hours over time, hours by project, hours by work type, and recent timesheets.

#### Scenario: Employee views personal projects and worked hours
- **WHEN** an authenticated `USER` with an active `employee` profile opens `/dashboard`
- **THEN** the dashboard displays only their own worked hours, assigned/logged projects, work-type distribution, and recent timesheet periods with zero access to other employees' hours

#### Scenario: Inverted date range filter is rejected
- **WHEN** a caller submits `dateFrom > dateTo` to any dashboard analytics endpoint
- **THEN** Zod validation rejects the request with a validation error
