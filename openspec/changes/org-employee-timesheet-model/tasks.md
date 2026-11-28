# Tasks

## 1. Database Layer

- [x] 1.1 Extend `src/db/schema.ts` with `organization` table (`organization_status` enum, `slug` unique index, soft-delete columns) and nullable `user.organization_id` FK (`onDelete: "restrict"`, indexed), and verify `pnpm exec tsc --noEmit` passes.
- [x] 1.2 Add `employee_role`, `employee` (with 1:1 `user_id` FK for Admin-as-Employee, unique `(organization_id, employee_code)`, Tier-1 encrypted text columns, `national_id_hash` / `primary_phone_hash` blind indexes, and soft-delete columns), and `employee_attachment` tables + Drizzle relations in `src/db/schema.ts`, and verify `pnpm exec tsc --noEmit` passes.
- [x] 1.3 Add `project`, `project_member`, `timesheet` (`timesheet_status` enum, unique `(organization_id, employee_id, period_start, period_end)`), and `timesheet_entry` (`timesheet_work_type` enum, required `work_date`, `from_time`, `to_time`, `project_id`, `work_type`, `description`, derived `duration_minutes`, soft-delete columns) tables + composite indexes in `src/db/schema.ts`, and verify `pnpm exec tsc --noEmit` passes.
- [x] 1.4 Generate and review the explicit Drizzle migration via `pnpm db:generate`, apply it against the dev database via `pnpm db:migrate`, and verify all new tables, enums, and indexes exist cleanly.

## 2. Server Layer

- [x] 2.1 Add `EMPLOYEE_ENCRYPTION_KEYS` and `EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID` validation in `src/lib/env.ts` and `.env.example`, and verify `src/lib/env.test.ts` passes for valid and malformed keyrings.
- [x] 2.2 Implement `src/server/crypto/key-provider.ts` and `src/server/crypto/employee-cipher.ts` (AES-256-GCM + tenant/record AAD `inhouse-monitoring:v1:{organizationId}:{table}:{column}:{recordId}` + HKDF-SHA256 DEK/BIK + HMAC-SHA256 blind indexes + branded `EncryptedString` + runtime `assertEncryptedPayload()`), and verify unit tests in `src/server/crypto/employee-cipher.test.ts` pass (round-trip Unicode, IND-CPA non-determinism, tamper detection, cross-tenant AAD rejection, key rotation, plaintext-write blocking).
- [x] 2.3 Extend `src/features/permissions/registry.ts` with `organizations.*`, `employees.*`, and `timesheets.*` feature keys and implement `requireOrgScope` in `src/server/auth/guards.ts`, and verify `src/server/permissions/rbac.test.ts` and `src/server/auth/guards.test.ts` pass including cross-organization `403 Forbidden` checks.
- [x] 2.4 Implement `organization.repository.ts`, `organization.service.ts`, and `src/features/organizations/server.ts` + Zod schemas (CRUD, unique slug, logo upload via `StorageProvider` blocking SVG, `SUPER_ADMIN`-only access, `organization.*` audit logs), and verify unit tests pass.
- [x] 2.5 Implement `employee-role.repository.ts`, `employee.repository.ts` (repository-boundary encryption/decryption + `isNull(deletedAt)` active filtering + per-org `EMP-0001` generation), `employee.service.ts` (acyclic role/manager hierarchy validation, Admin-as-Employee linking, private avatar/document upload & presigned download blocking SVG/executables, `employee.*` audit logs), and `src/features/employees/server.ts` + Zod schemas, and verify unit tests confirm zero plaintext Tier-1 PII reaches PostgreSQL.
- [x] 2.6 Implement `timesheet.repository.ts`, `timesheet.service.ts`, and `src/features/timesheets/server.ts` + Zod schemas (required 6 entry fields, server-derived `duration_minutes`, non-overlapping daily range validation, same-org assigned `project_id` validation, `DRAFT` → `SUBMITTED` → `APPROVED` / `REJECTED` workflow, self-approval block, `timesheet.*` audit logs), and verify unit tests pass.

## 3. UI Layer

- [x] 3.1 Add trilingual translation files (`organizations.json`, `employees.json`, `timesheets.json`) across `src/i18n/locales/{en,ta,si}/` and update `dashboard.json` and `settings.json`, and verify `src/i18n/locales.parity.test.ts` passes with 100% key parity.
- [x] 3.2 Update Dashboard Sidebar (`src/features/dashboard/navigation.ts` & `AppSidebar`) with role-gated navigation entries for **Organizations** (`/organizations`, `SUPER_ADMIN`), **Employees** (`/employees`, `SUPER_ADMIN` / `ADMIN`), and **Timesheets** (`/timesheets`, all roles), and verify navigation unit tests pass.
- [x] 3.3 Build `/organizations` management views (`SUPER_ADMIN` create/edit/list organizations & provision org `ADMIN`s) and per-organization **Employee Roles** hierarchy management UI (`ADMIN` / `SUPER_ADMIN`), following `ADR-003` restraint and mobile responsiveness (`360px+`).
- [x] 3.4 Build the sectioned single-open accordion Employee registration & profile form (`/employees/new`, `/employees/$employeeId`) with left section-status indicators (mobile strip `< lg`), avatar/document upload controls, and Admin-as-Employee account linking, and verify form validation and submission flows.
- [x] 3.5 Build the `/timesheets` employee submission workspace (period selector, repeatable entry rows with Date, From Time, To Time, Project, Type of Work, Description, live duration total, Submit action) and manager/admin Review & Approval queue (Approve / Reject with required reason), and verify responsive UI and state transitions.

## 4. Verification

- [x] 4.1 Run `pnpm check`, `pnpm exec tsc --noEmit`, `pnpm test`, and `pnpm build` on feature branch `feat/org-employee-timesheet-model` and verify all checks exit `0`.
- [x] 4.2 Bump `package.json` version (`v0.2.0` per `ADR-018`), update `deviation.md` with any implementation deviations (or confirm "No deviations"), push `feat/org-employee-timesheet-model`, and open a Pull Request to `develop`.
