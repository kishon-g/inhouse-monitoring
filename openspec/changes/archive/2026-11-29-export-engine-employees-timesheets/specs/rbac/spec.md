# rbac Delta Specification

## ADDED Requirements

### Requirement: Export Feature Permissions
The RBAC registry SHALL include:
- `employees.export` (group `employees`, parent `employees.list.view`, defaults: `SUPER_ADMIN: true`, `ADMIN: true`, `USER: false`)
- `timesheets.export.own` (group `timesheets`, parent `timesheets.own.manage`, defaults: `SUPER_ADMIN: true`, `ADMIN: true`, `USER: true`)
- `timesheets.export.org` (group `timesheets`, parent `timesheets.review`, defaults: `SUPER_ADMIN: true`, `ADMIN: true`, `USER: false`)

#### Scenario: Default export permissions for USER role
- **WHEN** default RBAC permissions are resolved for `USER`
- **THEN** `timesheets.export.own` is enabled while `employees.export` and `timesheets.export.org` are disabled
