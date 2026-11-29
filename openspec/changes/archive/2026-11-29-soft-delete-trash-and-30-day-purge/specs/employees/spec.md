## ADDED Requirements

### Requirement: Soft Delete & Optional Permanent Delete for Employees and Roles
Deleting an employee (single or bulk) or employee role SHALL soft-delete to Trash by default (`<entity>.trashed` audit log) and SHALL permanently delete only when `permanent: true` is passed by a caller with `trash.permanent_delete` (`<entity>.permanently_deleted` audit log with storage cleanup).

#### Scenario: Employee soft delete hides from active queries
- **WHEN** an employee is soft-deleted
- **THEN** they are excluded from `listEmployees`, `getEmployeeDetails`, `getEmployeesForExport`, and project member selectors.
