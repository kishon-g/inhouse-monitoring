## MODIFIED Requirements

### Requirement: Super Admin Platform-Wide Organization Dashboard
Authenticated `SUPER_ADMIN` accounts SHALL receive a platform-wide `/dashboard` showing summary KPIs (total organizations, active employees, total logged hours, timesheet approval rate) and Recharts visualizations across all organizations, with optional `organizationId` and date-range (`dateFrom <= dateTo`) URL filtering. The filter bar SHALL include an organization switcher listing **All Organizations** (default) and every active organization by name; selecting an organization SHALL scope all KPIs and charts to it.

#### Scenario: Super Admin views cross-organization analytics
- **WHEN** an authenticated `SUPER_ADMIN` opens `/dashboard` without an `organizationId` param
- **THEN** the switcher shows **All Organizations** and the server aggregates active organizations, employees, logged hours, work-type breakdown, and timesheet statuses across all organizations

#### Scenario: Super Admin selects a single organization
- **WHEN** a `SUPER_ADMIN` chooses an organization in the switcher
- **THEN** the URL gains `organizationId=<id>` and every KPI and chart shows only that organization's data

#### Scenario: Super Admin returns to all organizations
- **WHEN** a `SUPER_ADMIN` chooses **All Organizations** or clicks **Clear filters**
- **THEN** the `organizationId` param is removed and platform-wide data is shown

#### Scenario: Stale or unknown organization id
- **WHEN** `/dashboard` loads with an `organizationId` that is not an active organization
- **THEN** the switcher falls back to **All Organizations** and the stale param is removed

#### Scenario: Non-Super-Admin attempts to call Super Admin analytics endpoint
- **WHEN** an `ADMIN` or `USER` invokes a `SUPER_ADMIN`-only dashboard server function (including the organization options list)
- **THEN** the server rejects the request with `403 Forbidden`

#### Scenario: Switcher hidden for other roles
- **WHEN** an `ADMIN` or `USER` opens `/dashboard`
- **THEN** no organization switcher is rendered and data remains bound to `session.user.organizationId`
