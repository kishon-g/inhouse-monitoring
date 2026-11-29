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

### Requirement: All Employees Viewport-Locked Data Table and Columns
The `/employees` (**All Employees**) route SHALL render a viewport-locked data table powered by `@tanstack/react-table` with a top-mounted horizontal `ScrollBar` above a sticky `<thead>`, uniform `text-sm` (`tabular-nums` for codes, phones, dates, and weekly hours), truncation tooltips on text-heavy columns, and 21 ordered columns: Select, Actions, Employee ID (`employeeCode`, default `ASC` sort), Employee (avatar + full name), Organization (`SUPER_ADMIN` only), Work Email, Primary Phone, Employee Role, System Role, Department, Job Title, Reporting Manager, Employment Type, Work Mode, Status, Hire Date, Work Location, Weekly Hours, Documents, Created At, and Modified At.

#### Scenario: SUPER_ADMIN vs ADMIN column visibility
- **WHEN** an organization `ADMIN` views `/employees`
- **THEN** the **Organization** column is omitted from the table and column customizer, whereas a `SUPER_ADMIN` sees the **Organization** column

### Requirement: Server-Side Search, Sorting, Pagination, and Tenant Isolation
`listEmployeesFn` SHALL accept `{ page, pageSize (10|20|50|100), sortBy, sortDir, search, organizationIds[], employeeRoleIds[], departments[], employmentStatuses[], employmentTypes[], workModes[], systemRoles[] }`, enforce `employees.list.view` permission, unconditionally scope non-`SUPER_ADMIN` callers to `session.user.organizationId`, decrypt Tier-1 PII phone fields before case-insensitive search, and return `{ items, totalCount, page, pageSize, totalPages }`.

#### Scenario: Non-SUPER_ADMIN cannot query another organization
- **WHEN** an `ADMIN` supplies `organizationIds` belonging to another organization
- **THEN** the server ignores the cross-tenant filter and returns only employees belonging to `session.user.organizationId`

### Requirement: Right-Side Accordion Filter Drawer and Custom Columns Drawer
The `/employees` toolbar SHALL provide a debounced search bar, a **Filters** icon button with active count badge opening a right-side `Drawer` (`type="single" collapsible` accordion sections for Organization [`SUPER_ADMIN` only], Employee Role, Department, Employment Status, Employment Type, Work Mode, and System Role with **Clear all**, **Cancel**, and **Apply Filters**), and a **Custom Columns** button opening a right-side `Drawer` for drag-and-drop column reordering and visibility toggling with **Actions** locked at the top, at-least-one-data-column validation, and `localStorage` persistence (`inhouse_monitoring_employees_columns_v1`).

#### Scenario: Filter drawer discards unapplied changes on Cancel
- **WHEN** a user toggles filter checkboxes in the Filter drawer and clicks **Cancel**
- **THEN** the drawer closes without modifying the active query filters

### Requirement: Row Kebab Actions, Bulk Delete, Documents Drawer, and View/Edit Workspace
Each employee row SHALL provide a kebab menu with **View** (`/employees/$employeeId`), **Edit** (`/employees/$employeeId?mode=edit`), and **Delete** (`ConfirmActionDialog` soft-delete with `employee.trashed` audit log), alongside toolbar bulk **Delete (n)**, a **Documents** column trigger opening a right-side preview `Drawer` with **Download** and **Fullscreen** image lightbox, and a reusable `EmployeeForm` supporting `create`, `view`, and `edit` modes with `Breadcrumb` navigation.

#### Scenario: Admin views and edits an employee via `/employees/$employeeId`
- **WHEN** an `ADMIN` clicks **View** from a row kebab menu and then clicks **Edit**
- **THEN** `/employees/$employeeId` renders `EmployeeForm` in read-only `view` mode with a `Breadcrumb` and switches to `edit` mode to persist updates via `updateEmployeeFn` with `employee.updated` audit logging

### Requirement: Trilingual Employees Table and Drawer Translations
All `/employees` table headers, toolbar controls, filter/column/document drawers, pagination labels, empty states, kebab actions, and view/edit form controls SHALL have 100% key parity across `en`, `ta`, and `si` in `src/i18n/locales/{en,ta,si}/employees.json`.

#### Scenario: Locale files maintain 100% key parity
- **WHEN** the i18n parity check runs against `employees.json` for `en`, `ta`, and `si`
- **THEN** all three locale files contain the exact same set of keys

### Requirement: Employees PDF and Excel Export
Authorized users with `employees.export` SHALL be able to export selected employee records from `/employees` (toolbar and row kebab menu) and individual employee dossiers from `/employees/$employeeId` (view mode only) as **PDF** or **Excel (`.xlsx`)**.
- Exports SHALL honor the user's visible Custom Columns order (`inhouse_monitoring_employees_columns_v1`), while always excluding `actions`, `attachmentCount`, `createdAt`, and `updatedAt`.
- If zero exportable columns remain visible, the UI SHALL show a localized warning toast and abort export.
- Exporting 1 employee to PDF SHALL render an A4 Portrait Employee Dossier; exporting >1 employees to PDF SHALL render a table.
- `getEmployeesForExportFn` SHALL enforce `employees.export`, strict `organization_id` scoping, PII decryption, and record `employee.exported` in `audit_log`.

#### Scenario: Admin exports selected employees honoring Custom Columns
- **WHEN** an `ADMIN` selects 2 employees in `/employees` and exports to Excel or PDF
- **THEN** only visible exportable columns in the user's configured order are included, `actions`/`attachmentCount`/`createdAt`/`updatedAt` are excluded, and `employee.exported` is logged

### Requirement: Soft Delete & Optional Permanent Delete for Employees and Roles
Deleting an employee (single or bulk) or employee role SHALL soft-delete to Trash by default (`<entity>.trashed` audit log) and SHALL permanently delete only when `permanent: true` is passed by a caller with `trash.permanent_delete` (`<entity>.permanently_deleted` audit log with storage cleanup).

#### Scenario: Employee soft delete hides from active queries
- **WHEN** an employee is soft-deleted
- **THEN** they are excluded from `listEmployees`, `getEmployeeDetails`, `getEmployeesForExport`, and project member selectors.
