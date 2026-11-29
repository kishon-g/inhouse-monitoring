# projects Specification

## Purpose
TBD - created by archiving change project-management. Update Purpose after archive.

## Requirements

### Requirement: Organization-Scoped Project Creation and Required Team Roles
An organization `ADMIN` (strictly within `session.user.organizationId`) or `SUPER_ADMIN` (for a specified `organizationId`) SHALL be able to create and manage projects requiring `name`, `description`, `start_date`, `end_date` (`>= start_date`), `status`, auto-generated per-org `project_code` (`PRJ-0001`), and at least one assigned active employee for each required `project_member_role` (`PM`, `TECH_LEAD`, `DEV`, `DESIGNER`, `QA`).

#### Scenario: Admin creates a project with all required team roles
- **WHEN** an authenticated `ADMIN` submits a valid project with `name`, `description`, `startDate <= endDate`, and same-organization employees assigned as `PM`, `TECH_LEAD`, `DEV`, `DESIGNER`, and `QA`
- **THEN** the system generates a unique `PRJ-0001`-style code, persists `project` and `project_member` rows transactionally, and writes a `project.created` entry to `audit_log`

#### Scenario: Missing required team role or invalid date range is rejected
- **WHEN** a caller submits a project with `endDate < startDate` or leaves any of `PM`, `TECH_LEAD`, `DEV`, `DESIGNER`, or `QA` empty
- **THEN** validation rejects the request without modifying the database

### Requirement: Same-Tenant Member Isolation and Role-Based Visibility
Every employee assigned to a project SHALL belong to the same `organization_id` as the project; cross-organization employee IDs SHALL be rejected with `403 Forbidden`. Organization `ADMIN`s SHALL view all active projects in their organization, while `USER` employees SHALL view only active projects to which they are assigned.

#### Scenario: Assigning an employee from another organization is blocked
- **WHEN** an `ADMIN` in Organization A attempts to assign an `employeeId` belonging to Organization B to a project
- **THEN** the server rejects the transaction with `403 Forbidden` and persists no project or membership rows

#### Scenario: Employee sees only assigned projects
- **WHEN** an authenticated `USER` opens `/projects` or invokes `listProjectsFn`
- **THEN** the server returns only active projects within `session.user.organizationId` where the user's `employee.id` appears in `project_member`

### Requirement: Soft Delete & Optional Permanent Delete for Projects
Deleting a project SHALL soft-delete to Trash by default (`project.trashed`) and SHALL permanently delete only when `permanent: true` is passed by a caller with `trash.permanent_delete` (`project.permanently_deleted`).

#### Scenario: Soft-deleted project excluded from active selectors
- **WHEN** a project is soft-deleted
- **THEN** it is excluded from active project lists and timesheet project dropdowns.
