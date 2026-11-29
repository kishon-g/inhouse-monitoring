## ADDED Requirements

### Requirement: Soft Delete, Optional Permanent Delete & Total Minutes Recalculation
Deleting a timesheet or timesheet entry SHALL soft-delete to Trash by default (or permanently delete when `permanent: true` and `trash.permanent_delete` is granted), and deleting or restoring an individual `timesheet_entry` SHALL transactionally recalculate parent `timesheet.total_minutes` over active (`deleted_at IS NULL`) entries.

#### Scenario: Soft-deleting an entry recalculates parent total_minutes
- **WHEN** a `timesheet_entry` is soft-deleted
- **THEN** its `deleted_at` is set and the parent `timesheet.total_minutes` equals the sum of remaining active entries.
