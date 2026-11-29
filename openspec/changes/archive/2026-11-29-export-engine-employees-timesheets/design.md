# Design: Export Engine, Employees Export & Timesheets Export

## Architecture Overview
1. **Domain-Agnostic Export Engine (`src/lib/export/`)**:
   - `ExportDocumentConfig<T>` gains optional `forceTableLayout`, `reportHeaderFields`, `totalsRow`, and `summaryFooterSections` without breaking existing callers (`buildAuditLogExportConfig`).
   - `pdf-engine.tsx` renders `reportHeaderFields` above `<Table>`, `totalsRow` as the final `<TR>`, and `summaryFooterSections` below `<Table>`.
   - `excel-engine.ts` writes `reportHeaderFields` above the frozen table header row (adjusting `ySplit`), appends `totalsRow` after data rows, and writes `summaryFooterSections` below.
2. **RBAC (`src/features/permissions/registry.ts`)**:
   - `employees.export` (parent: `employees.list.view`)
   - `timesheets.export.own` (parent: `timesheets.own.manage`)
   - `timesheets.export.org` (parent: `timesheets.review`)
3. **Employees Export**:
   - `getEmployeesForExportFn` -> `getEmployeesForExport` -> `findActiveEmployeesForExport` (decrypts PII, excludes attachments, enforces `organization_id`, logs `employee.exported`).
   - `employee-export-adapter.ts` filters out `select`, `actions`, `attachmentCount`, `createdAt`, `updatedAt`, preserves Custom Columns order, and builds single-record dossier or multi-row table configs.
4. **Timesheets Export**:
   - `getTimesheetsForExportFn` -> `getTimesheetsForExport` -> `findActiveTimesheetsForExport` (joins `employee`, `organization`, `project`, `reviewer`; enforces `timesheets.export.own` vs `timesheets.export.org`; logs `timesheet.exported`).
   - `timesheet-export-adapter.ts` flattens entries and builds `forceTableLayout: true` configs with header metadata, totals row, and Project/Work-Type breakdowns.
