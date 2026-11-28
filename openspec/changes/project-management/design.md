# Design

## Context
See `proposal.md`. The `project` and `project_member` tables, enums (`project_status`, `project_member_role`), and unique/composite indexes already exist in `src/db/schema.ts` and Neon PostgreSQL (`drizzle/0001_gorgeous_jackpot.sql`).

## Goals / Non-Goals
**Goals:** Implement the full server layer, RBAC permissions, trilingual UI (`/projects`, `/projects/new`), and unit tests for `ADR-019`.
**Non-Goals:** Dashboard analytics charts (`ADR-009`), export adapters (`ADR-012`), or `/trash` restore UI (`ADR-017`).

## Decisions
1. **Transactional Project + Member Persistence:** `insertProjectWithMembers` and `updateProjectWithMembers` write `project` and `project_member` rows inside a single Drizzle transaction after verifying every unique `employeeId` is an active employee in `organizationId`.
2. **Multi-Hat Support:** Distinct roles (`PM`, `TECH_LEAD`, `DEV`, `DESIGNER`, `QA`) are stored as separate `project_member` rows, allowing a small-team employee to hold more than one role without violating `(project_id, employee_id, project_role)`.
3. **Role-Scoped Listing:** `listProjects` returns all active org projects for `SUPER_ADMIN` / `ADMIN` (`projects.manage`) and only assigned projects (`project_member.employee_id = currentEmployee.id`) for `USER` (`projects.view`).

## Risks / Trade-offs
- **[Risk] Employee tries to log timesheets before any project exists** → **Mitigation:** `/projects/new` is directly accessible from `/projects` for `ADMIN`/`SUPER_ADMIN`, and immediately populates `/timesheets`'s assigned project selector.
