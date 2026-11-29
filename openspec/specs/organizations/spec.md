# organizations Specification

## Purpose
TBD - created by archiving change org-employee-timesheet-model. Update Purpose after archive.

## Requirements

### Requirement: Multi-Organization Registry and Lifecycle
The system SHALL support multiple independent organizations stored in `organization`, each identified by a globally unique lowercase `slug`, display `name`, IANA `timezone`, lifecycle `status` (`ACTIVE`, `SUSPENDED`, `ARCHIVED`), optional contact metadata and logo, and soft-delete fields (`deleted_at`, `deleted_by`).

#### Scenario: Super Admin creates a new organization
- **WHEN** an authenticated `SUPER_ADMIN` submits valid organization details with a unique `slug` and `timezone`
- **THEN** the system creates an active `organization` record, records an immutable `organization.created` audit log entry, and returns the created organization

#### Scenario: Duplicate organization slug is rejected
- **WHEN** a `SUPER_ADMIN` submits an organization with a `slug` already used by an existing organization
- **THEN** the server rejects the request with a validation conflict error without creating a duplicate record

### Requirement: Strict Organization Tenant Isolation
Every `ADMIN` and `USER` account SHALL be bound to exactly one `organization_id`, and all server-side reads and mutations for non-`SUPER_ADMIN` callers SHALL unconditionally scope queries to `session.user.organizationId` regardless of client-supplied parameters.

#### Scenario: Admin attempts to access another organization's records
- **WHEN** an authenticated `ADMIN` belonging to Organization A invokes any employee, role, attachment, or timesheet endpoint referencing a record or `organizationId` from Organization B
- **THEN** the server ignores the client-supplied `organizationId` or rejects the cross-tenant reference with `403 Forbidden`

#### Scenario: Super Admin views and manages across all organizations
- **WHEN** an authenticated `SUPER_ADMIN` lists organizations or scopes a request to a specific `organizationId`
- **THEN** the server permits cross-organization visibility and management, including provisioning `ADMIN` accounts within any active organization

### Requirement: Organization Logo Upload Security
Organization logos SHALL be stored behind `StorageProvider` under tenant-prefixed private keys (`orgs/{organizationId}/logo/{uuid}.{ext}`), enforcing a `2 MB` size limit and MIME/magic-byte allowlist (`image/jpeg`, `image/png`, `image/webp`) while strictly blocking SVG files.

#### Scenario: Uploading an SVG logo is rejected
- **WHEN** a user uploads an `image/svg+xml` file as an organization logo
- **THEN** the server rejects the upload with a validation error and stores no object

### Requirement: Soft Delete & Optional Permanent Delete for Organizations
Deleting an organization (`SUPER_ADMIN` only) SHALL soft-delete to Trash by default (`organization.trashed`) and SHALL permanently delete (including org logo and employee storage objects) only when `permanent: true` is passed (`organization.permanently_deleted`).

#### Scenario: Active slug lookup excludes soft-deleted organizations
- **WHEN** an organization is soft-deleted
- **THEN** it is excluded from active organization lists and active slug uniqueness checks.
