# Design

## Context
ADR-009 §3.1 already defines `organizationId` as an optional Super Admin URL param, and `querySuperAdminSummary` / `querySuperAdminCharts` already accept it. What is missing is the UI control, an options source usable by the dashboard, and verification that every widget honours the filter.

## Goals / Non-Goals
**Goals:** URL-driven switcher for `SUPER_ADMIN` only, real organization names, default All Organizations, all widgets scoped, trilingual labels.
**Non-Goals:** New DB objects, per-user persistence, multi-select, changes for `ADMIN` / `USER`.

## Decisions
1. **Dedicated options endpoint:** `listDashboardOrganizationsFn` (GET) → service checks `requirePermission("dashboard.overview.view")` and `role === "SUPER_ADMIN"` (else `403`), then returns `{ id, name }[]` of active organizations ordered by name. Avoids reusing `listOrganizationsFn`, which requires `organizations.manage` and returns full records.
2. **URL as state:** The switcher reads/writes `organizationId` via the existing `dashboardSearchSchema`; no extra client state. Stale ids are detected once options load and removed with `navigate({ replace: true })`.
3. **Query keys:** Existing summary/chart queries already include `filters`, so changing `organizationId` refetches automatically. Options query key `["dashboard","organizations"]` falls under the `["dashboard"]` invalidation prefix (ADR-009 §4.5), so creating/deleting organizations refreshes it.
4. **Component:** `shadcn/ui` `Select` placed first in the filter group, rendered only when `ctx.role === "SUPER_ADMIN"`. Uses `All Organizations` sentinel value mapped to no param.
5. **Chart behavior when scoped:** Org-comparison charts show the single organization; growth chart organization series is omitted when scoped. The implementation must be verified against the repository for the growth/trend queries and fixed if any widget ignores the filter.

## Risks / Trade-offs
- A widget that ignores `organizationId` would show misleading platform-wide data → covered by repository tests per widget.
- Many organizations make a long list → acceptable now; revisit with a searchable combobox if the count grows.
