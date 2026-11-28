# employees Specification

## Purpose
TBD - created by archiving change org-employee-timesheet-model. Update Purpose after archive.

## Requirements

### Requirement: Per-Organization Hierarchical Employee Roles
Each organization SHALL maintain its own `employee_role` hierarchy separate from system auth roles (`user.role`), supporting `name`, optional `code`, `parent_role_id`, `hierarchy_level` (`>= 1`, strictly greater than parent level), and `can_approve_timesheets`, with acyclic tree validation within the same organization.

#### Scenario: Admin creates a child employee role in their organization
- **WHEN** an organization `ADMIN` creates an `employee_role` referencing a `parent_role_id` in the same organization with a higher `hierarchy_level`
- **THEN** the system persists the role scoped to `session.user.organizationId` and records an `employee_role.created` audit entry

#### Scenario: Cyclic or cross-organization parent role is rejected
- **WHEN** an `ADMIN` attempts to set `parent_role_id` to a descendant role (forming a cycle) or to a role belonging to another organization
- **THEN** the server rejects the mutation with a validation or `403 Forbidden` error

### Requirement: Employee Profile, Per-Org Code, and Admin-as-Employee Linking
Each organization SHALL manage `employee` records containing identity, avatar, contact, emergency contact, residential address, employment placement (`employee_role_id`, optional same-org `manager_employee_id`, `department`, `job_title`, `employment_type`, `work_mode`, `employment_status`, `hire_date`, `weekly_hours_target`), unique per-org `employee_code` (`EMP-0001`), soft-delete fields, and optional 1:1 `user_id` linking for both `USER` and `ADMIN` accounts.

#### Scenario: Admin creates an employee account with Admin-as-Employee support
- **WHEN** a `SUPER_ADMIN` or organization `ADMIN` creates an employee linked to an active `USER` or `ADMIN` login account within the same organization
- **THEN** the system generates or validates a unique `employee_code` for that organization, validates same-org `employee_role_id` and `manager_employee_id`, persists the employee record, and logs `employee.created`

#### Scenario: Self-managing or cross-tenant manager assignment is blocked
- **WHEN** a caller sets `manager_employee_id` to the employee's own ID, creates a reporting cycle, or references an employee from another organization
- **THEN** the server rejects the request without modifying the database

### Requirement: Application-Level Employee PII Encryption at Rest
All Tier-1 sensitive employee PII columns (`national_id`, `date_of_birth`, `primary_phone`, `secondary_phone`, `personal_email`, residential address fields, emergency contact fields, and `employee_attachment.file_name`) SHALL be encrypted at the repository boundary using AES-256-GCM with tenant-and-record AAD (`inhouse-monitoring:v1:{organizationId}:{table}:{column}:{recordId}`), dedicated `EMPLOYEE_ENCRYPTION_KEYS`, and HMAC-SHA256 blind indexes (`national_id_hash`, `primary_phone_hash`).

#### Scenario: Creating an employee writes only ciphertext for Tier-1 PII
- **WHEN** an employee record with National ID, date of birth, phone, and address is persisted through the employee repository
- **THEN** PostgreSQL stores only `enc:v1:<kid>:<iv>:<tag>:<ciphertext>` envelopes for Tier-1 columns alongside tenant-scoped blind indexes, and authorized reads return exact decrypted plaintext

#### Scenario: Tampered or cross-tenant ciphertext fails closed
- **WHEN** a ciphertext envelope is altered or decrypted with a mismatched `organizationId`, `table`, `column`, or `recordId` AAD
- **THEN** decryption fails loudly with a decryption error rather than returning corrupted or plaintext data

### Requirement: Employee Avatar and Document Upload Security
Employee avatars (`<= 2 MB`, `JPG`/`PNG`/`WebP`) and documents (`<= 10` files, `<= 10 MB` each, `PDF`/`DOCX`/`JPG`/`PNG`/`WebP`) SHALL be stored via `StorageProvider` under `orgs/{organizationId}/employees/{employeeId}/...` with SVG and executable formats strictly blocked and downloads gated by authenticated tenant-scoped presigned URLs.

#### Scenario: Downloading another organization's employee attachment is blocked
- **WHEN** an authenticated user from Organization A requests a download URL for an `employee_attachment` belonging to Organization B
- **THEN** the server rejects the request with `403 Forbidden` or `404 Not Found` without issuing a presigned URL

### Requirement: Sectioned Accordion Employee Form and Trilingual UI
The employee registration and profile workspace (`/employees/new`, `/employees/$employeeId`) SHALL use a sectioned single-open accordion layout with left section-status indicators (collapsing to a mobile strip below `lg`) and 100% key-parity translations across `en`, `ta`, and `si` in `employees.json`.

#### Scenario: Completing a valid form section advances to the next section
- **WHEN** an administrator completes all required fields in Section 1 and clicks **Next**
- **THEN** the section indicator turns green, Section 1 collapses, and Section 2 expands automatically without horizontal overflow on mobile viewports
