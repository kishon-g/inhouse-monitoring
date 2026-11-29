# Proposal: Export Engine, Employees Export & Timesheets Export

## Why
Organizations, administrators, and individual employees need clean, printable **PDF** reports and spreadsheet-ready **Excel (`.xlsx`)** files for payroll reconciliation, project billing, HR records, and personal work logs. While `src/lib/export/` already provides a plug-and-play PDF/Excel engine, **All Employees** (`/employees`) and **Timesheets** (`/timesheets`) do not yet have export adapters, server functions, RBAC permissions, or UI export entry points.

## What Changes
- Extend `src/lib/export/` (`types.ts`, `pdf-engine.tsx`, `excel-engine.ts`) with optional `forceTableLayout`, `reportHeaderFields`, `totalsRow`, and `summaryFooterSections` so tabular reports (such as Timesheets) can render structured header metadata, a bottom totals row, and summary breakdowns in both PDF and Excel.
- Add 3 RBAC feature keys in `src/features/permissions/registry.ts`: `employees.export`, `timesheets.export.own`, and `timesheets.export.org`.
- Implement Employees export:
  - Server repository/service/function (`getEmployeesForExportFn`) enforcing `employees.export`, strict `organization_id` scoping, PII decryption (`ADR-010`), and `employee.exported` audit logging (`ADR-016`).
  - `employee-export-adapter.ts` honoring Custom Columns (`ADR-008`) while excluding `actions`, `attachmentCount`, `createdAt`, and `updatedAt`, supporting both single-record Employee Dossier PDF and multi-row table PDF/Excel.
  - UI entry points on `/employees` (toolbar `Export (n)` button and row kebab `Export -> PDF | Excel`) and `/employees/$employeeId` (view mode header).
- Implement Timesheets export:
  - Server repository/service/function (`getTimesheetsForExportFn`) enforcing `timesheets.export.own` for own timesheets (`USER` and `ADMIN`) and `timesheets.export.org` for team/org timesheets (`ADMIN`/`SUPER_ADMIN`), blocking cross-employee export by `USER` with `403`, and recording `timesheet.exported` in `audit_log`.
  - `timesheet-export-adapter.ts` rendering report header metadata, all 6 required entry fields (`Date`, `From`, `To`, `Project`, `Type of Work`, `Description`) plus `Duration`, `Total Hours` totals row, and Project/Work-Type breakdown summaries.
  - UI entry points on `/timesheets` in both **My Timesheets** and **Approvals** (bulk selection toolbar + per-row export menu).
- Maintain 100% trilingual UI key parity (`en`, `ta`, `si`) while keeping exported PDF/Excel documents strictly in English (`NotoSans`).

## Out of Scope
- Localized non-English (Tamil/Sinhala) PDF body typography or translated exported document headers.
- A standalone `/timesheets/$timesheetId` route (timesheets are managed and exported directly from `/timesheets`).
- CSV export format (`.xlsx` via `exceljs` is the canonical spreadsheet format).

## Applicable ADRs
- `ADR-001` (Tech Stack: TanStack Start, Drizzle, Neon, Zod, Vitest)
- `ADR-003` (UI Restraint & Mobile Responsiveness)
- `ADR-004` (Trilingual i18n `en`/`ta`/`si`)
- `ADR-006` (Immutable Audit Logging)
- `ADR-007` (Organization, Employee & Timesheet Data Model)
- `ADR-008` (All Employees Table & Custom Columns)
- `ADR-010` (Employee PII Encryption)
- `ADR-011` (RBAC Permissions Dashboard)
- `ADR-012` (Export Engine, Employees & Timesheets Export)
- `ADR-016` (Audit Log Viewer)
- `ADR-019` (Projects)
