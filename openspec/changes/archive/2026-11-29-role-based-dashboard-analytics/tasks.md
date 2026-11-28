# Tasks

## 1. Server Layer

- [x] 1.1 Implement `src/features/dashboard/schemas.ts` (`dashboardFilterSchema` with `dateFrom <= dateTo` validation) and verify schema unit tests pass.
- [x] 1.2 Implement `src/server/repositories/dashboard.repository.ts`, `src/server/services/dashboard.service.ts` (strict `SUPER_ADMIN` / `ADMIN` / `USER` role & tenant scoping, zero PII), and `src/features/dashboard/server.ts`, and verify `src/server/services/dashboard.service.test.ts` passes.

## 2. UI Layer

- [x] 2.1 Update `src/i18n/locales/{en,ta,si}/dashboard.json` with 100% trilingual key parity for all role dashboard KPIs, chart headings, filters, and empty states, and verify `src/i18n/locales.parity.test.ts` passes.
- [x] 2.2 Implement role-based Recharts dashboards in `src/features/dashboard/components/role-dashboards.tsx` and wire `/dashboard` (`src/routes/_app/dashboard.tsx`) with URL-driven filters, `Organization | My Work` toggle for Admin-as-Employee, independent TanStack Query widgets, and `Skeleton` / `Empty` states.

## 3. Verification & Release

- [x] 3.1 Run `pnpm check`, `pnpm exec tsc --noEmit`, `pnpm test`, and `pnpm build` and verify all pass.
- [x] 3.2 Archive `role-based-dashboard-analytics`, bump `package.json` to `0.4.0`, PR to `develop`, cherry-pick via `release/v0.4.0` to `main`, and publish `v0.4.0` GitHub Release.
