# employees Delta Specification

## ADDED Requirements

### Requirement: Employees PDF and Excel Export
Authorized users with `employees.export` SHALL be able to export selected employee records from `/employees` (toolbar and row kebab menu) and individual employee dossiers from `/employees/$employeeId` (view mode only) as **PDF** or **Excel (`.xlsx`)**.
- Exports SHALL honor the user's visible Custom Columns order (`inhouse_monitoring_employees_columns_v1`), while always excluding `actions`, `attachmentCount`, `createdAt`, and `updatedAt`.
- If zero exportable columns remain visible, the UI SHALL show a localized warning toast and abort export.
- Exporting 1 employee to PDF SHALL render an A4 Portrait Employee Dossier; exporting >1 employees to PDF SHALL render a table.
- `getEmployeesForExportFn` SHALL enforce `employees.export`, strict `organization_id` scoping, PII decryption, and record `employee.exported` in `audit_log`.

#### Scenario: Admin exports selected employees honoring Custom Columns
- **WHEN** an `ADMIN` selects 2 employees in `/employees` and exports to Excel or PDF
- **THEN** only visible exportable columns in the user's configured order are included, `actions`/`attachmentCount`/`createdAt`/`updatedAt` are excluded, and `employee.exported` is logged
