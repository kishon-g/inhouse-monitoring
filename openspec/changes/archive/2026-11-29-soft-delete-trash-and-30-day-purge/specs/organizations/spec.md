## ADDED Requirements

### Requirement: Soft Delete & Optional Permanent Delete for Organizations
Deleting an organization (`SUPER_ADMIN` only) SHALL soft-delete to Trash by default (`organization.trashed`) and SHALL permanently delete (including org logo and employee storage objects) only when `permanent: true` is passed (`organization.permanently_deleted`).

#### Scenario: Active slug lookup excludes soft-deleted organizations
- **WHEN** an organization is soft-deleted
- **THEN** it is excluded from active organization lists and active slug uniqueness checks.
