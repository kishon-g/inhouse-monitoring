# Design: All Employees Data Table & Filtering

## Architecture
- **Hybrid SQL + Repository Decryption Search/Sort**:
  - `queryEmployeesPage` in `src/server/repositories/employee.repository.ts` applies SQL `WHERE` clauses for `deletedAt IS NULL`, tenant isolation (`organizationId`), `organizationIds` (`SUPER_ADMIN` only), `employeeRoleIds`, `departments`, `employmentStatuses`, `employmentTypes`, `workModes`, and `systemRoles`.
  - Because `primaryPhone`, `secondaryPhone`, and `employee_attachment.fileName` are encrypted at rest with AES-256-GCM (`ADR-010`), rows matching the SQL predicates are decrypted via `decryptEmployeeRow` before applying case-insensitive `search` across all ADR-008 §4.1 fields, deterministic sorting across all 19 sortable columns, and pagination.
- **TanStack Router Layout Split**:
  - `src/routes/_app/employees.tsx` becomes a minimal `<Outlet />` layout route.
  - `src/routes/_app/employees.index.tsx` renders `EmployeesDataTable`.
  - `src/routes/_app/employees.new.tsx` renders `EmployeeForm` in `create` mode.
  - `src/routes/_app/employees.$employeeId.tsx` renders `Breadcrumb` + `EmployeeForm` in `view` or `edit` mode (`?mode=edit`).
- **Modular UI Components (`src/features/employees/components/`)**:
  - `employee-columns.ts` (column definitions & `localStorage` persistence)
  - `employees-data-table.tsx` (viewport-locked table, toolbar, top-mounted horizontal `ScrollBar`, pagination, bulk delete)
  - `employees-filter-drawer.tsx` (right-side `Drawer` with single-open `Accordion`)
  - `employees-columns-drawer.tsx` (right-side `Drawer` with drag-and-drop reordering & switches)
  - `employee-documents-drawer.tsx` (right-side `Drawer` with download & fullscreen image lightbox)
  - `employee-form.tsx` (reusable sectioned accordion form for `create`, `view`, `edit`)
