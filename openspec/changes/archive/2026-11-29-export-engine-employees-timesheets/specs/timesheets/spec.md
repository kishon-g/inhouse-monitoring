# timesheets Delta Specification

## ADDED Requirements

### Requirement: Timesheets PDF and Excel Export (Self-Service & Org Scope)
Every employee (`USER`, `ADMIN`, `SUPER_ADMIN`) with `timesheets.export.own` SHALL be able to export their own timesheet periods from `/timesheets` (My Timesheets) as **PDF** or **Excel (`.xlsx`)**.
- Users with `timesheets.export.org` SHALL be able to export team/organization timesheets from `/timesheets` (Approvals) within their `organization_id` scope.
- `getTimesheetsForExportFn` SHALL block `USER` callers from exporting another employee's timesheet with `403 Forbidden` and record `timesheet.exported` in `audit_log`.
- Exported timesheets SHALL include document header metadata (Employee, Code, Organization, Period, Status, Total Hours, and Review info when present), all 6 required entry fields (`Date`, `From`, `To`, `Project`, `Type of Work`, `Description`) plus `Duration`, a `Total Hours` totals row, and Project/Work-Type breakdown summaries.

#### Scenario: Employee exports own timesheet to PDF
- **WHEN** a `USER` exports their own timesheet from `/timesheets`
- **THEN** `getTimesheetsForExportFn` authorizes via `timesheets.export.own`, logs `timesheet.exported`, and downloads a PDF with header metadata, daily entries, total hours, and breakdowns

#### Scenario: Employee attempts to export another employee's timesheet
- **WHEN** a `USER` without `timesheets.export.org` requests export for another employee's timesheet ID
- **THEN** `getTimesheetsForExportFn` rejects the request with `403 Forbidden`
