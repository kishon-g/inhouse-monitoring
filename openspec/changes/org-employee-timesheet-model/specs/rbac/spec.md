# rbac Specification (Delta)

## MODIFIED Requirements

### Requirement: Complete Feature Permission Registry and Default Parity
The system SHALL maintain a single typed registry covering every feature across the application domains (**Dashboard & Analytics**, **Organizations**, **Employees**, **Timesheets**, **User Management**, **Account & Security**, **Access Control**, and **Audit Logs**), with explicit boolean defaults for `SUPER_ADMIN`, `ADMIN`, and `USER`. Any unknown or unregistered feature key SHALL fail closed (`false`).

#### Scenario: Initial rollout preserves existing role access
- **WHEN** the application runs after migrating the `role_permission` table with organization, employee, role-hierarchy, and timesheet permissions
- **THEN** `organizations.*` permissions are enabled exclusively for `SUPER_ADMIN`, `employees.*` management permissions are enabled for `SUPER_ADMIN` and `ADMIN` and disabled for `USER`, `timesheets.own.*` permissions are enabled for all three roles, user management remains enabled for `SUPER_ADMIN` and `ADMIN`, Danger Zone remains locked off for `SUPER_ADMIN`, and Access Control remains locked on exclusively for `SUPER_ADMIN`

#### Scenario: Unknown permission key fails closed
- **WHEN** the authorization layer evaluates an unregistered feature key
- **THEN** access is denied (`false`) and no privilege is granted

## ADDED Requirements

### Requirement: Organization-Scoped Authorization Guard
Server-side authorization guards SHALL combine RBAC permission checks with mandatory tenant scoping (`requireOrgScope`), deriving `organizationId` from the authenticated session for `ADMIN` and `USER` accounts and rejecting cross-organization access with `403 Forbidden`.

#### Scenario: Permitted Admin is still restricted to their own organization
- **WHEN** an `ADMIN` with `employees.edit` enabled invokes an update targeting an employee in another organization
- **THEN** `requireOrgScope` rejects the request with `403 Forbidden`
