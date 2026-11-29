## ADDED Requirements

### Requirement: Trash RBAC Permissions
The system SHALL define `trash.view`, `trash.restore`, and `trash.permanent_delete` under the `trash` permission group in `FEATURE_PERMISSION_REGISTRY`, with `SUPER_ADMIN` locked on and `ADMIN`/`USER` configurable.

#### Scenario: Permanent delete requires trash.permanent_delete
- **WHEN** a caller without `trash.permanent_delete` attempts an immediate or manual permanent delete
- **THEN** the server rejects the request with `403` (`FORBIDDEN_PERMISSION`).
