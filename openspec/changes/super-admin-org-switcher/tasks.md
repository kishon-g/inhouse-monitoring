# Tasks

## 1. Server Layer
- [ ] 1.1 Add `listDashboardOrganizations` to `src/server/services/dashboard.service.ts` (Super Admin only, `403` otherwise, returns active `{ id, name }` ordered by name) with a repository query and `listDashboardOrganizationsFn` in `src/features/dashboard/server.ts`.
- [ ] 1.2 Audit `querySuperAdminSummary` / `querySuperAdminCharts` so every widget (KPIs, trend, employees/hours by org, work type, status, growth) honours `organizationId`; fix gaps.
- [ ] 1.3 Add/extend `dashboard.service.test.ts` for options-list authorization (SUPER_ADMIN ok; ADMIN/USER `403`) and scoped-vs-unscoped results.

## 2. UI Layer
- [ ] 2.1 Add the organization `Select` (All Organizations + org names) to `src/routes/_app/dashboard.tsx`, Super Admin only, URL-driven; include in **Clear filters** and stale-id fallback.
- [ ] 2.2 Adjust `role-dashboards.tsx` so org-comparison and growth charts render sensibly when scoped to one organization.
- [ ] 2.3 Add switcher aria-label key to `src/i18n/locales/{en,ta,si}/dashboard.json` with parity.

## 3. Verification
- [ ] 3.1 Run `pnpm check`, `pnpm exec tsc --noEmit`, and `pnpm test` (including `locales.parity.test.ts`).
- [ ] 3.2 Manually verify: default All Organizations, selecting an org, clearing, stale id, and no switcher for ADMIN/USER.
- [ ] 3.3 Record outcome in `deviation.md`.
