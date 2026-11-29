# Tasks: Export Engine, Employees Export & Timesheets Export

## Engine & RBAC
- [x] Extend `src/lib/export/types.ts`, `src/lib/export/pdf-engine.tsx`, and `src/lib/export/excel-engine.ts` with `forceTableLayout`, `reportHeaderFields`, `totalsRow`, and `summaryFooterSections`
- [x] Add `employees.export`, `timesheets.export.own`, and `timesheets.export.org` to `src/features/permissions/registry.ts`

## Server & Repositories
- [x] Add `exportEmployeesSchema` (`src/features/employees/schemas.ts`), `findActiveEmployeesForExport` (`src/server/repositories/employee.repository.ts`), `getEmployeesForExport` (`src/server/services/employee.service.ts`), and `getEmployeesForExportFn` (`src/features/employees/server.ts`)
- [x] Add `exportTimesheetsSchema` (`src/features/timesheets/schemas.ts`), `findActiveTimesheetsForExport` (`src/server/repositories/timesheet.repository.ts`), `getTimesheetsForExport` (`src/server/services/timesheet.service.ts`), and `getTimesheetsForExportFn` (`src/features/timesheets/server.ts`)

## Adapters & UI
- [x] Create `src/features/employees/export/employee-export-adapter.ts` and wire export UI in `src/features/employees/components/employees-data-table.tsx` and `src/routes/_app/employees.$employeeId.tsx`
- [x] Create `src/features/timesheets/export/timesheet-export-adapter.ts` and wire export UI in `src/routes/_app/timesheets.tsx` (My Timesheets & Approvals)

## i18n & Verification
- [x] Add trilingual i18n keys (`en`, `ta`, `si`) in `employees.json`, `timesheets.json`, and `settings.json`
- [x] Add/update unit tests for export engine, adapters, services, and RBAC, then run `pnpm check`, `pnpm exec tsc --noEmit`, `pnpm test`, and `pnpm build`
