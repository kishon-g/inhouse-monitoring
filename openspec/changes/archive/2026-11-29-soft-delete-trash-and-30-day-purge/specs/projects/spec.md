## ADDED Requirements

### Requirement: Soft Delete & Optional Permanent Delete for Projects
Deleting a project SHALL soft-delete to Trash by default (`project.trashed`) and SHALL permanently delete only when `permanent: true` is passed by a caller with `trash.permanent_delete` (`project.permanently_deleted`).

#### Scenario: Soft-deleted project excluded from active selectors
- **WHEN** a project is soft-deleted
- **THEN** it is excluded from active project lists and timesheet project dropdowns.
