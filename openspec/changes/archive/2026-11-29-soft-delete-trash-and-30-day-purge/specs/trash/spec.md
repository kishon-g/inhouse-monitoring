# trash Specification

## Purpose

Provides a unified, tenant-scoped 30-day Trash (Recycle Bin) workspace (`/trash`) for soft-deleted core domain records (`organization`, `employee`, `project`, `timesheet`, `timesheet_entry`, `employee_role`), supporting conflict-guarded restore, optional immediate or manual permanent deletion with object storage cleanup, and automated 30-day permanent purge.

## ADDED Requirements

### Requirement: Tenant-Scoped Trash Listing
The system SHALL list soft-deleted records in `/trash` ordered newest-deleted first, scoped by caller role: `SUPER_ADMIN` sees all organizations and all 6 entity types; `ADMIN` sees their own `organization_id` across `employee`, `project`, `timesheet`, `timesheet_entry`, and `employee_role`; `USER` sees only their own `timesheet` and `timesheet_entry` records within their own `organization_id`.

#### Scenario: Role-scoped listing in /trash
- **WHEN** an `ADMIN` requests Trash items
- **THEN** only soft-deleted records belonging to their `organization_id` (excluding `organization` records) are returned with `daysRemaining` computed against the 30-day retention window.

### Requirement: Conflict-Guarded Restore
The system SHALL validate referential and uniqueness invariants before clearing `deleted_at` and `deleted_by` on restore, rejecting conflicts with a typed domain error.

#### Scenario: Duplicate code or inactive parent blocks restore
- **WHEN** a user attempts to restore an employee whose `employee_code` or `work_email` collides with an active employee in the same organization, or whose parent organization/role is soft-deleted
- **THEN** the restore is rejected with a typed conflict error and no record is modified.

### Requirement: Automated 30-Day Permanent Purge
The system SHALL permanently delete records whose `deleted_at` is older than 30 days (child entities before parent entities), delete associated object storage keys best-effort, and record a `trash.auto_purged` `SYSTEM` audit log entry.

#### Scenario: Cron endpoint triggers purgeExpiredTrash(30)
- **WHEN** `/api/cron/purge-trash` is called with a valid `Authorization: Bearer ${CRON_SECRET}` header
- **THEN** expired rows and their stored files are permanently deleted and a `200` summary is returned.
