## ADDED Requirements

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
