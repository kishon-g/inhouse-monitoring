# Proposal: All Employees Data Table & Filtering

## Why
Platform `SUPER_ADMIN`s and organization `ADMIN`s need a fast, structured, viewport-locked data table on `/employees` (**All Employees**) to browse, search, sort, filter, customize columns, preview documents, and act on employee records while strictly enforcing `organization_id` tenant isolation (`ADR-007`, `ADR-008`).

## What Changes
- **Server-Side Query & Filtering (`src/features/employees/schemas.ts`, `src/server/repositories/employee.repository.ts`, `src/server/services/employee.service.ts`, `src/features/employees/server.ts`)**:
  - Upgrade `listEmployeesFn` to support server-side pagination (`10 | 20 | 50 | 100`, default `20`), sorting across all 19 sortable columns (default `employeeCode ASC`), debounced case-insensitive search (including decrypted Tier-1 phone numbers), and multi-facet filtering (`organizationIds` for `SUPER_ADMIN` only, `employeeRoleIds`, `departments`, `employmentStatuses`, `employmentTypes`, `workModes`, `systemRoles`).
  - Add `getEmployeeFilterOptionsFn` (`GET`), `getEmployeeDetailsFn` (`POST` with signed avatar & attachment URLs), and `deleteEmployeesBulkFn` (`POST` with `employee.trashed` audit logging).
- **All Employees Data Table & Drawers (`src/features/employees/components/`, `src/routes/_app/employees*.tsx`)**:
  - Viewport-locked table with top-mounted horizontal `ScrollBar`, sticky `<thead>`, 21 columns (`Organization` visible to `SUPER_ADMIN` only), uniform `text-sm` + `tabular-nums`, truncation tooltips, row selection checkboxes, kebab actions (**View**, **Edit**, **Delete**), and `Pagination` footer.
  - Right-side **Filters** drawer (`Drawer direction="right"`, single-open `Accordion`, draft/apply/cancel/clear-all) and **Custom Columns** drawer (drag-and-drop reordering, visibility toggles, locked **Actions** column, `localStorage` persistence `inhouse_monitoring_employees_columns_v1`).
  - Right-side **Documents** preview drawer with download and fullscreen image lightbox.
  - Reusable `EmployeeForm` (`create`, `view`, `edit` modes) and `/employees/$employeeId` route with `Breadcrumb`.
- **Trilingual i18n (`src/i18n/locales/{en,ta,si}/employees.json`)**:
  - 100% key parity across English, Tamil, and Sinhala.

## Out of Scope
- Bulk CSV/Excel employee import or export.
- Permanent hard-delete UI (soft-delete / Trash with 30-day retention is used per `ADR-007`).
- Changes to `employee` or `employee_attachment` database table schemas (existing schema already includes `employee_code` and all required columns).

## Applicable ADRs
- `ADR-001` (Tech Stack: TanStack Start, Drizzle, Neon, TanStack Table)
- `ADR-003` (UI Design Restraint & Mobile Responsiveness)
- `ADR-004` (Trilingual i18n `en` / `ta` / `si`)
- `ADR-005` (Dashboard Layout & Viewport-Locked Shell)
- `ADR-006` (RBAC, `ConfirmActionDialog`, Audit Logging)
- `ADR-007` (Multi-Organization, Employee & Timesheet Data Model)
- `ADR-008` (All Employees Data Table, Readable ID & Filtering)
- `ADR-010` (Application-Level Tier-1 PII Encryption)
- `ADR-018` (Git Flow & Pre-Commit Quality Gates)
