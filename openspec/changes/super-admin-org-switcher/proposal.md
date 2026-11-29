# Proposal

## Why

The Super Admin `/dashboard` (ADR-009 §3.1) already aggregates across all organizations and the server accepts an optional `organizationId`, but the UI gives no way to pick an organization. Super Admins need to narrow every KPI and chart to a single organization without leaving the Overview page.

## What Changes

- **Organization switcher (Super Admin only, ADR-009 §3.1):** Add a `Select` to the Overview filter bar with **All Organizations** (default) followed by every active organization by real name. Choosing one sets `?organizationId=<id>`; choosing **All Organizations** removes it. Not rendered for `ADMIN` / `USER`.
- **Server:** Add a Super-Admin-gated `listDashboardOrganizationsFn` returning only `id` and `name` of active organizations, so the dashboard does not depend on the `organizations.manage` permission. Verify the existing Super Admin summary/chart queries correctly scope every widget (KPIs, trend, work type, status, growth) to the selected organization and that the three-table scoping in `dashboard.repository.ts` is consistent.
- **UI behavior:** Unknown or inactive `organizationId` falls back to All Organizations and drops the stale param. **Clear filters** also resets the switcher. Org-comparison charts collapse to the single selected organization.
- **i18n:** Reuse `overview.filters.allOrganizations`; add an aria-label key for the switcher in `en`, `ta`, `si`.
- **ADR:** `docs/ADR-009-dashboard-analytics-and-charts.md` §3.1 updated with the switcher rules (done on this branch).

### Out of Scope
- Org switching for `ADMIN` or `USER` (remain bound to their own organization).
- Persisting the selection beyond the URL (no cookie/localStorage/user preference).
- Multi-select organizations.
- Changes to other pages' organization filters, DB schema, or export.

## Capabilities

### Modified Capabilities
- `dashboard-analytics`: Super Admin dashboard gains a URL-driven organization switcher scoping all widgets to one organization.

## Impact

- **Server:** `src/features/dashboard/server.ts`, `src/server/services/dashboard.service.ts`, `src/server/repositories/dashboard.repository.ts` (+ tests).
- **UI:** `src/routes/_app/dashboard.tsx`, `src/features/dashboard/components/role-dashboards.tsx`.
- **i18n:** `src/i18n/locales/{en,ta,si}/dashboard.json`.
- **Applicable ADRs:** ADR-003, ADR-004, ADR-005, ADR-006, ADR-009, ADR-011.
