# Tasks: All Employees Data Table & Filtering

## Database
- [x] Verify existing `employee`, `employee_role`, `employee_attachment`, `organization`, and `user` schema columns and indexes support ADR-008 (`employee_code`, `organization_id`, `deleted_at`, `employment_status`, etc.).

## Server
- [x] Add `EMPLOYEE_SORT_COLUMNS`, `listEmployeesQuerySchema`, `getEmployeeDetailsSchema`, and `bulkDeleteEmployeesSchema` to `src/features/employees/schemas.ts`.
- [x] Implement `queryEmployeesPage`, `getEmployeeFilterOptionsFromDb`, `findActiveEmployeeDetailsById`, and `softDeleteEmployeesByIds` in `src/server/repositories/employee.repository.ts`.
- [x] Implement `listEmployeesPaginated`, `getEmployeeFilterOptions`, `getEmployeeDetails`, and `deleteEmployeesBulk` in `src/server/services/employee.service.ts`.
- [x] Update `listEmployeesFn` and add `getEmployeeFilterOptionsFn`, `getEmployeeDetailsFn`, and `deleteEmployeesBulkFn` in `src/features/employees/server.ts`.
- [x] Update `src/routes/_app/projects.new.tsx` to pass paginated query input and unwrap `res.items`.

## UI
- [x] Add trilingual translations with 100% key parity to `src/i18n/locales/{en,ta,si}/employees.json`.
- [x] Create `src/features/employees/components/employee-columns.ts`.
- [x] Create `src/features/employees/components/employees-filter-drawer.tsx`.
- [x] Create `src/features/employees/components/employees-columns-drawer.tsx`.
- [x] Create `src/features/employees/components/employee-documents-drawer.tsx`.
- [x] Create `src/features/employees/components/employee-form.tsx`.
- [x] Create `src/features/employees/components/employees-data-table.tsx`.
- [x] Split `src/routes/_app/employees.tsx` into `<Outlet />` + `employees.index.tsx`, refactor `employees.new.tsx`, and add `employees.$employeeId.tsx`.

## Verification
- [x] Expand `src/server/services/employee.service.test.ts` with tests for pagination, tenant isolation, filter options, details, bulk delete, and i18n key parity.
- [x] Run `pnpm build`, `pnpm check`, `pnpm exec tsc --noEmit`, and `pnpm test`.
