# Inhouse Monitoring — ADR-009: Role-Based Dashboard Overview Analytics & Charts

> Canonical architectural specification for the `/dashboard` (**Overview**) analytics experience, role-specific dashboards (`SUPER_ADMIN` platform-wide, `ADMIN` organization-scoped, `USER` personal projects & worked hours), Recharts visualization suite, URL-driven dashboard filters, server-side PostgreSQL aggregations, and independent TanStack Query widgets.
>
> **Builds on:** `ADR-001` (TanStack Start + Drizzle + Neon + TanStack Query + Recharts), `ADR-003` (UI Restraint & Mobile Responsiveness), `ADR-004` (Trilingual i18n `en`/`ta`/`si`), `ADR-005` (`/dashboard` Overview Shell & Independent Widget Queries), `ADR-006` (RBAC), `ADR-007` (Multi-Organization, Employee & Timesheet Data Model), `ADR-008` (`/employees` Table & Filter Drill-Down).

---

## 1. Purpose & Role-Driven Scope

The `/dashboard` (**Overview**) experience adapts dynamically to the authenticated user's **System Role** (`ADR-006`, `ADR-007`), ensuring every role sees only the operational metrics relevant to their scope with **strict server-side tenant isolation**:

| Role | Dashboard Scope | Core Questions Answered |
|---|---|---|
| **`SUPER_ADMIN`** | **Platform-wide (All Organizations)** | How many organizations and employees are active? How are hours logged and timesheets approved across organizations? How fast is platform adoption growing? |
| **`ADMIN`** | **Single Organization (`session.user.organizationId`)** | What is my organization's headcount by department/role? Which projects and work types consume the most hours? Which timesheets are pending approval? *(If Admin is also an Employee, can toggle to **My Work**.)* |
| **`USER` (Employee)** | **Personal (`employee.id` within own organization)** | Which projects am I working on? How many hours have I worked this week/month vs. my target? How is my time split by work type (`Development`, `QA`, `Generic`, etc.)? What is the status of my submitted timesheets? |

---

## 2. Dashboard Layout & Visual Hierarchy (`ADR-003` Compliant)

All three role views share the same `ADR-003` restraint: **no marketing copy, no decorative KPI chrome, no nested bordered boxes, and no `<Separator />` dividers**. Grouping is achieved through spacing, alignment, and typographic hierarchy.

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Overview   [Org | My Work]*        [ Role-Specific Filters ] [ Dates ▾ ]│
├─────────────────────────────────────────────────────────────────────────┤
│  KPI 1              KPI 2                  KPI 3              KPI 4     │
│  Primary Value      Primary Value          Primary Value      Primary   │
├─────────────────────────────────────────────────────────────────────────┤
│  Primary Time-Series Chart (Full-Width — Area / ComposedChart)          │
├────────────────────────────────────┬────────────────────────────────────┤
│  Chart 2 (Horizontal BarChart)     │  Chart 3 (Donut / BarChart)        │
├────────────────────────────────────┼────────────────────────────────────┤
│  Chart 4 (BarChart / Tabs)         │  Chart 5 (Donut / Summary Widget)  │
├────────────────────────────────────┴────────────────────────────────────┤
│  Secondary Full-Width Trend / Activity Chart (when applicable)          │
└─────────────────────────────────────────────────────────────────────────┘
* [Org | My Work] segmented toggle appears only for ADMIN accounts that also have a linked employee profile.
```

### Responsive Grid Rules
- **Header & Filter Bar:** Single row on `md+` (`flex-col gap-4 md:flex-row md:items-center md:justify-between`); stacks cleanly on mobile (`360px+`) with zero horizontal overflow.
- **Scroll Container:** The `/dashboard` scrollable `<main>` region hides its vertical scrollbar (`scrollbar-width: none` with WebKit fallback) while preserving vertical scrolling.
- **Summary Metric Strip:** `grid-cols-2 lg:grid-cols-4 gap-6`. Clean label (`text-sm text-muted-foreground`) over primary value (`text-2xl font-semibold tabular-nums`) with optional concise sub-metric.
- **Chart Grid:** `grid-cols-1 lg:grid-cols-2 gap-10`, with primary time-series charts spanning full width (`lg:col-span-2`).

---

## 3. Role-Specific Dashboards, Filters & Widgets

All charts are built with **Recharts** (`ResponsiveContainer`) and themed exclusively with Inhouse Monitoring CSS custom properties (`--chart-1` through `--chart-5`, `--foreground`, `--muted-foreground`, `--border`, `--popover`) defined in `src/styles.css` for full **light and dark mode** legibility.

### 3.1 `SUPER_ADMIN` Dashboard (All Organizations)
- **URL Search Params:** `organizationId` (optional drill-down to a single org), `workType`, `dateFrom`, `dateTo` (validated `dateFrom <= dateTo`).
- **Organization Switcher (Super Admin only):** The Overview filter bar renders a `shadcn/ui` `Select` listing **All Organizations** (default, no `organizationId` param) followed by every active organization by real name (alphabetical).
  - Selecting an organization sets `?organizationId=<id>`; selecting **All Organizations** removes the param. The selection is URL-driven, so it is shareable and survives reload, and is cleared by **Clear filters**.
  - The switcher is **not rendered** for `ADMIN` or `USER`; their dashboards remain bound to `session.user.organizationId` and ignore any client-supplied `organizationId`.
  - Options are loaded through a Super-Admin-gated dashboard-scoped server function (`listDashboardOrganizationsFn`, returning only `id` and `name`) so the dashboard does not depend on the `organizations.manage` permission. Non-Super-Admin callers receive `403 Forbidden`.
  - An `organizationId` that is unknown or not active falls back to **All Organizations** in the UI with the stale param removed.
  - Scoped behavior: all KPIs and charts recompute for the chosen organization. "Total Organizations" shows 1. "Employees by Organization" and "Logged Hours by Organization" collapse to that single organization. The Platform Growth chart is scoped to the chosen organization (its organization series is omitted).
- **Summary KPI Strip (`getSuperAdminDashboardSummaryFn`):**
  1. **Total Organizations:** Active organization count (with suspended/archived count as subtext).
  2. **Total Employees:** Active employees across all organizations.
  3. **Total Hours Logged:** Sum of `timesheet_entry.duration_minutes / 60` across all organizations in the selected period (`tabular-nums`, 1 decimal place).
  4. **Timesheet Approval Rate:** Percentage of submitted timesheets marked `APPROVED` (with pending `SUBMITTED` count as subtext).
- **Charts:**
  1. **Platform Hours Logged Trend** (`lg:col-span-2`, `ComposedChart`): Monthly/weekly total logged hours (`Bar`, `--chart-1`) and active submitting employees (`Line`, `--chart-2`).
  2. **Employees by Organization** (Horizontal `BarChart`): Top 8 organizations ranked by active employee count. Clicking a bar drills down to `/employees?organizationId=<id>`.
  3. **Logged Hours by Organization** (Horizontal `BarChart`): Top 8 organizations ranked by total logged hours in the selected period.
  4. **Work Type Distribution** (Donut `PieChart`): Platform-wide hours split by `timesheet_entry.work_type` (`DEVELOPMENT`, `QA`, `DESIGN`, `MEETING`, `SUPPORT`, `DOCUMENTATION`, `GENERIC`, `OTHER`).
  5. **Timesheet Status Breakdown** (Donut `PieChart`): Count and share of timesheets across `DRAFT`, `SUBMITTED`, `APPROVED`, and `REJECTED`.
  6. **Platform Growth — Last 12 Months** (`lg:col-span-2`, `AreaChart`): Monthly newly created organizations and newly onboarded employees (zero-filled for continuous timeline).

### 3.2 `ADMIN` Dashboard (Own Organization Only)
- **Scope Enforcement:** Server **always** binds queries to `session.user.organizationId` (ignoring any client-supplied `organizationId`).
- **Admin-as-Employee Toggle:** If the `ADMIN` has a linked `employee` profile (`ADR-007`), a segmented `Tabs` control (`Organization` | `My Work`) switches between the Organization view below and the personal Employee view (§3.3).
- **URL Search Params:** `view` (`"org" | "personal"`), `department`, `employeeRoleId`, `projectName`, `workType`, `dateFrom`, `dateTo`.
- **Summary KPI Strip (`getOrgAdminDashboardSummaryFn`):**
  1. **Total Employees:** Active employees in the organization (with probation / on-leave subtext).
  2. **Total Hours Logged:** Organization-wide hours logged in the selected period.
  3. **Pending Approvals:** Count of `SUBMITTED` timesheets awaiting review.
  4. **Active Projects:** `COUNT(DISTINCT project_name)` logged within the organization during the period.
- **Charts:**
  1. **Organization Worked Hours Over Time** (`lg:col-span-2`, `ComposedChart`): Daily/weekly total logged hours (`Bar`, `--chart-1`) vs. expected capacity based on `employee.weekly_hours_target` (`Line`, `--chart-2`).
  2. **Hours by Project** (Horizontal `BarChart`): Top 8 projects (`project_name`) ranked by logged hours.
  3. **Hours by Type of Work** (Donut `PieChart`): Breakdown across `DEVELOPMENT`, `QA`, `DESIGN`, `MEETING`, `SUPPORT`, `DOCUMENTATION`, `GENERIC`, `OTHER`.
  4. **Employees by Department & Role** (Horizontal `BarChart` with `Department` | `Employee Role` segmented tabs): Active headcount grouped by `department` or `employee_role.name` (ordered by hierarchy level / count). Clicking a bar drills down to `/employees` with that filter pre-selected.
  5. **Timesheet Status Overview** (Donut `PieChart`): Organization timesheets across `DRAFT`, `SUBMITTED`, `APPROVED`, and `REJECTED`.
  6. **Workforce Breakdown** (Vertical `BarChart` with `Employment Type` | `Work Mode` segmented tabs): Distribution across `FULL_TIME`/`PART_TIME`/`CONTRACT`/`INTERN`/`FREELANCE` and `ONSITE`/`REMOTE`/`HYBRID`.

### 3.3 Employee (`USER`) Dashboard (Personal Projects & Worked Hours)
- **Scope Enforcement:** Server **always** binds queries to `session.user.organizationId` AND the authenticated user's own `employee.id` — employees can never query other employees' hours from the personal dashboard.
- **URL Search Params:** `projectName`, `workType`, `dateFrom`, `dateTo` (default: current week or current month preset).
- **Summary KPI Strip (`getEmployeeDashboardSummaryFn`):**
  1. **Hours Worked:** Total hours logged by the employee in the selected period (with subtext comparing against `weekly_hours_target`, e.g., `38.5h / 40h target`).
  2. **Projects Worked On:** Count of distinct `project_name` values logged by the employee in the selected period.
  3. **Average Daily Hours:** Mean worked hours per logged workday (`tabular-nums`, 1 decimal place).
  4. **Timesheet Status:** Status summary of the employee's latest/current timesheet (`Draft`, `Submitted`, `Approved`, `Rejected`) plus count of any `REJECTED` or `DRAFT` periods requiring action.
- **Charts & Widgets:**
  1. **My Worked Hours Over Time** (`lg:col-span-2`, `ComposedChart`): Daily or weekly worked hours (`Bar`, `--chart-1`) alongside daily/weekly target reference (`Line`, `--chart-2`).
  2. **My Projects Breakdown** (Horizontal `BarChart`): Projects (`project_name`) the employee is working on, ranked by total worked hours in the period (with percentage share in tooltip). Clicking a project navigates to `/timesheets` filtered by that project.
  3. **Hours by Type of Work** (Donut `PieChart`): Personal time distribution across `DEVELOPMENT`, `QA`, `DESIGN`, `MEETING`, `SUPPORT`, `DOCUMENTATION`, `GENERIC`, `OTHER`.
  4. **Recent Timesheets** (Compact read-only summary list): Last 5 timesheet periods showing date range, total hours (`tabular-nums`), status badge (`DRAFT`/`SUBMITTED`/`APPROVED`/`REJECTED`), and a direct link to open or submit a timesheet (`/timesheets`).

---

## 4. Server Architecture, Independent Queries & Performance

### 4.1 Layered Server Structure (`ADR-001` §9 & §13)
Follow the canonical vertical layering with zero raw Drizzle queries in route or component files:

```text
Role Dashboard Widget (useQuery)
        ↓
TanStack Start Server Function (src/features/dashboard/server.ts)
        ↓  (requireAuth() + role & organizationId scoping + Zod filter validation)
Dashboard Service (src/server/services/dashboard.service.ts)
        ↓
Dashboard Repository (src/server/repositories/dashboard.repository.ts)
        ↓  (PostgreSQL aggregate queries via Drizzle)
Neon PostgreSQL
```

### 4.2 Independent Query Endpoints
Per `ADR-001` §13 and `ADR-005` §4, **do not build a single monolithic dashboard endpoint**. Each widget owns an independent TanStack Query hook and server function scoped by role:
- **Filter Options:** `getDashboardFilterOptionsFn` (`GET` — returns only options permitted for the caller's role & organization).
- **Summary Strips:** `getSuperAdminDashboardSummaryFn`, `getOrgAdminDashboardSummaryFn`, `getEmployeeDashboardSummaryFn`.
- **Chart Widgets:** Independent server functions for each time-series, organization comparison, project hours, work-type breakdown, department/role headcount, timesheet status, workforce profile, and recent timesheets widget.

### 4.3 Authorization & Security
- Every dashboard server function enforces `requireAuth()` and checks `session.user.role`:
  - `SUPER_ADMIN`-only endpoints reject `ADMIN` and `USER` callers with `403 Forbidden`.
  - `ADMIN` endpoints reject `USER` callers with `403 Forbidden` and unconditionally enforce `organizationId = session.user.organizationId`.
  - Employee personal endpoints unconditionally enforce `organizationId = session.user.organizationId` AND `employeeId = currentEmployee.id`.
- Date range validation (`dateFrom <= dateTo`) is enforced both in UI dropdowns/calendars and in shared server-side Zod schemas (`src/features/dashboard/schemas.ts`).
- No sensitive employee PII (national IDs, personal phone numbers, residential addresses) is ever returned by dashboard analytics endpoints.

### 4.4 PostgreSQL Indexes (`src/db/schema.ts`)
To keep aggregate queries fast across multi-tenant data, ensure targeted composite indexes via explicit Drizzle migrations:
- `employee`: `(organization_id, employment_status)`, `(organization_id, department)`, `(organization_id, employee_role_id)`.
- `timesheet`: `(organization_id, status, period_start)`, `(organization_id, employee_id, period_start)`.
- `timesheet_entry`: `(organization_id, work_date)`, `(organization_id, project_name)`, `(organization_id, work_type)`, `(timesheet_id, work_date)`.

### 4.5 Cache Invalidation
- Organization, employee, and timesheet mutations (`createOrganizationFn`, `createEmployeeFn`, `updateEmployeeFn`, `submitTimesheetFn`, `reviewTimesheetFn`, etc.) invalidate the `["dashboard"]` TanStack Query prefix so Overview metrics stay fresh immediately.

---

## 5. Loading, Empty States, Accessibility & i18n

1. **Skeleton-Only Initial Load & Centered Empty States:**
   - During initial unfiltered load (`isSummaryLoading && !hasActiveFilters`), render **only** matched-height `shadcn/ui` `Skeleton` placeholders across the page title, filter bar, summary strip, and every chart section.
   - When there is no data yet (e.g., no organizations for `SUPER_ADMIN`, no employees/timesheets for `ADMIN`, or no logged hours yet for `USER`), render a centered `shadcn/ui` `Empty` state with a role-appropriate CTA (**Create Organization**, **Add Employee**, or **Log Timesheet**).
   - When active filters match zero records, keep the header and filter bar visible and render a centered `Empty` state with a **Clear filters** action.
2. **Chart Accessibility:**
   - Every chart `<section>` has a clear `<h2>` heading and accessible `aria-label`.
   - Tooltips use high-contrast `--popover` / `--popover-foreground` tokens and `tabular-nums` formatting.
   - Numeric values and hours format according to the active locale (`Intl.NumberFormat`).
3. **Internationalization (`ADR-004`):**
   - All role dashboard titles, filter labels, KPI labels, chart headings, work-type labels, timesheet status labels, and empty states live in `src/i18n/locales/{en,ta,si}/dashboard.json` with **100% key parity** across English (`en`), Tamil (`ta`), and Sinhala (`si`).

---

## 6. AI Agent Rules

AI coding agents implementing or modifying the Inhouse Monitoring Overview dashboard MUST:
1. Render distinct, role-appropriate dashboards for **`SUPER_ADMIN`** (all organizations), **`ADMIN`** (own organization + optional `My Work` toggle if Admin-as-Employee), and **`USER`** (own projects, worked hours, work types, and timesheet status).
2. Enforce strict server-side role checks and `organization_id` / `employee_id` scoping on every dashboard server function—never trusting client-supplied `organizationId` or `employeeId` for non-`SUPER_ADMIN` callers.
3. Keep each widget independently queried and resilient (individual `Skeleton`, error, and `Empty` states)—never bundle all charts into a single monolithic query.
4. Follow `ADR-003` visual restraint strictly: no decorative KPI chrome, no marketing blurbs, no nested bordered containers, no `<Separator />` dividers, and full mobile responsiveness (`360px+`).
5. Use `--chart-1`..`--chart-5` and semantic theme tokens from `src/styles.css` so every Recharts visualization is readable in both light and dark themes.
6. Maintain 100% trilingual key parity (`en`, `ta`, `si`) in `src/i18n/locales/{en,ta,si}/dashboard.json` and add recommended composite indexes via explicit Drizzle migrations (`pnpm db:generate`).
