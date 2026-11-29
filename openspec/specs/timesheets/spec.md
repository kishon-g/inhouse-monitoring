# timesheets Specification

## Purpose
TBD - created by archiving change org-employee-timesheet-model. Update Purpose after archive.

## Requirements

### Requirement: Timesheet and Required Daily Entry Fields
Employees (including `ADMIN` accounts linked to an `employee` profile) SHALL create `timesheet` records (`status`, `total_minutes`, soft-delete fields; no user-entered period — `period_start`/`period_end` are server-derived from the min/max entry `work_date`) containing `timesheet_entry` rows where all 6 fields (`work_date`, `from_time`, `to_time`, `project_id`, `work_type`, `description`) are required and `duration_minutes` is derived server-side from `to_time - from_time`.

#### Scenario: Employee logs valid daily timesheet entries
- **WHEN** an authenticated employee adds a `timesheet_entry` with any valid `work_date`, `to_time > from_time`, an assigned same-organization `project_id`, a valid `work_type`, and a non-empty `description`
- **THEN** the server computes `duration_minutes`, stores the entry scoped to `session.user.organizationId`, and updates `timesheet.total_minutes` transactionally

#### Scenario: Invalid time range, overlap, or missing required field is rejected
- **WHEN** an employee submits an entry with `to_time <= from_time`, overlapping time intervals on the same `work_date`, a `project_id` outside their organization, or any missing required field
- **THEN** the server rejects the mutation with a descriptive validation error and leaves the timesheet unchanged

### Requirement: Timesheet Submission and Hierarchy-Aware Approval Workflow
Timesheets SHALL follow the state machine `DRAFT` → `SUBMITTED` → `APPROVED` | `REJECTED` (with `REJECTED` editable and resubmittable by the employee and `APPROVED` immutable to the employee). Review requires a same-organization reporting manager, a higher-ranked `employee_role` with `can_approve_timesheets = true`, an organization `ADMIN`, or a `SUPER_ADMIN`, and self-approval SHALL be blocked for non-`SUPER_ADMIN` callers.

#### Scenario: Employee submits a draft timesheet and manager approves it
- **WHEN** an employee submits a `DRAFT` timesheet containing at least one entry, and their reporting manager (or org `ADMIN`) approves it
- **THEN** the status transitions `DRAFT` → `SUBMITTED` → `APPROVED`, `reviewed_by_user_id` and `reviewed_at` are recorded, `timesheet.submitted` and `timesheet.approved` are written to `audit_log`, and further edits by the employee are blocked

#### Scenario: Employee attempts to self-approve or edit an approved timesheet
- **WHEN** an employee attempts to approve their own `SUBMITTED` timesheet or modify entries on an `APPROVED` timesheet
- **THEN** the server rejects the request with `403 Forbidden`

#### Scenario: Reviewer rejects a timesheet with a reason
- **WHEN** an authorized reviewer rejects a `SUBMITTED` timesheet with a non-empty `rejection_reason`
- **THEN** the status transitions to `REJECTED`, the reason is stored, `timesheet.rejected` is logged in `audit_log`, and the owning employee can edit entries and resubmit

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

### Requirement: Soft Delete, Optional Permanent Delete & Total Minutes Recalculation
Deleting a timesheet or timesheet entry SHALL soft-delete to Trash by default (or permanently delete when `permanent: true` and `trash.permanent_delete` is granted), and deleting or restoring an individual `timesheet_entry` SHALL transactionally recalculate parent `timesheet.total_minutes` over active (`deleted_at IS NULL`) entries.

#### Scenario: Soft-deleting an entry recalculates parent total_minutes
- **WHEN** a `timesheet_entry` is soft-deleted
- **THEN** its `deleted_at` is set and the parent `timesheet.total_minutes` equals the sum of remaining active entries.
