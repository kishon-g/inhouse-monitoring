# Tasks

## 1. Server Layer

- [x] 1.1 Add `projects` permission group (`projects.view`, `projects.manage`) in `src/features/permissions/registry.ts`, update `src/server/permissions/rbac.test.ts` and `settings.access-control.tsx`, and verify RBAC tests pass.
- [x] 1.2 Implement `src/features/projects/schemas.ts`, `src/server/repositories/project.repository.ts`, `src/server/services/project.service.ts`, and `src/features/projects/server.ts` with same-tenant member validation, per-org `PRJ-0001` code generation, and audit logging, and verify `src/server/services/project.service.test.ts` passes.

## 2. UI Layer

- [x] 2.1 Add trilingual `projects.json` (`en`/`ta`/`si`), update `dashboard.json` (`nav.projects`) and `settings.json` (`accessControl.groups.projects`), register `projects` namespace in `src/i18n/`, and verify `src/i18n/locales.parity.test.ts` passes.
- [x] 2.2 Add **Projects** (`/projects`) to `src/features/dashboard/navigation.ts` + `navigation.test.ts` and build `src/routes/_app/projects.tsx` and `src/routes/_app/projects.new.tsx` with team role assignment selectors (`PM`, `Tech Lead`, `Devs`, `Designers`, `QAs`).

## 3. Verification & Release

- [x] 3.1 Run `pnpm check`, `pnpm exec tsc --noEmit`, `pnpm test`, and `pnpm build` and verify all pass.
- [x] 3.2 Bump `package.json` to `0.3.0`, PR to `develop`, cherry-pick via `release/v0.3.0` to `main`, and publish `v0.3.0` GitHub Release.
