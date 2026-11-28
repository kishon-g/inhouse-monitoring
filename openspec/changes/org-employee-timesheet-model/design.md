# Design

## Context

See `proposal.md` for motivation and scope. The current codebase (`src/db/schema.ts`, `src/server/auth/guards.ts`, `src/features/permissions/registry.ts`) provides Better Auth authentication, 3-tier system roles (`SUPER_ADMIN`, `ADMIN`, `USER`), RBAC toggles, audit logging, storage providers (`src/integrations/storage/`), and trilingual i18n (`en`, `ta`, `si`), but has no multi-organization or employee/timesheet domain tables yet.

This design covers the database schema, tenant-isolation guard, repository-boundary PII encryption (`ADR-010`), service/repository layering (`ADR-001`), and core UI flows for `ADR-007` (including the `project` / `project_member` schema tables from `ADR-019` so `timesheet_entry.project_id` has a real foreign key from day one).

## Goals / Non-Goals

**Goals:**
- Establish a normalized, indexed multi-tenant relational schema in Drizzle (`organization`, `employee_role`, `employee`, `employee_attachment`, `project`, `project_member`, `timesheet`, `timesheet_entry`, plus `user.organization_id`).
- Enforce fail-closed server-side tenant isolation (`requireOrgScope`) across every repository and server function.
- Enforce fail-closed AES-256-GCM PII encryption with tenant-and-record AAD (`inhouse-monitoring:v1:{organizationId}:{table}:{column}:{recordId}`) and HMAC-SHA256 blind indexes at the `employee.repository.ts` boundary.
- Support Admin-as-Employee cleanly via 1:1 `employee.user_id` linking without conflating `user.role` (system access) and `employee_role` (organizational job hierarchy).
- Enforce all 6 required timesheet entry fields (`work_date`, `from_time`, `to_time`, `project_id`, `work_type`, `description`), server-derived `duration_minutes`, non-overlapping daily ranges, and hierarchy-aware approval.

**Non-Goals:**
- Advanced `/employees` table filtering, custom columns, or bulk actions UI (`ADR-008`).
- Role-based `/dashboard` Recharts analytics widgets (`ADR-009`).
- Full `/projects` management UI (`ADR-019`), PDF/Excel export adapters (`ADR-012`), or unified `/trash` UI and Vercel Cron purge (`ADR-017`).

## Decisions

### 1. Separate System Role (`user.role`) from Organizational Role (`employee_role`)
- **Decision:** Keep `user.role` (`SUPER_ADMIN`, `ADMIN`, `USER`) strictly for platform/RBAC authorization and model company job hierarchies in a per-organization `employee_role` table (`parent_role_id`, `hierarchy_level`, `can_approve_timesheets`).
- **Rationale:** Allows any organization to define custom hierarchies (e.g., Director → Manager → Lead → Engineer → Intern) and lets an `ADMIN` also hold an `employee` profile + `employee_role` (Admin-as-Employee) without breaking RBAC invariants.
- **Alternative Considered:** Expanding the global `user_role` pgEnum with company titles — rejected because titles vary per organization and cannot form per-tenant trees.

### 2. Mandatory `organization_id` Column on Every Tenant-Owned Table + `requireOrgScope`
- **Decision:** Store `organization_id NOT NULL` on `employee_role`, `employee`, `employee_attachment`, `project`, `project_member`, `timesheet`, and `timesheet_entry`, paired with a central `requireOrgScope(targetOrgId?)` guard in `src/server/auth/guards.ts`.
- **Rationale:** Eliminates accidental cross-tenant joins and ensures every repository query filters by `eq(table.organizationId, scope.organizationId)`. For `ADMIN`/`USER`, `scope.organizationId` is unconditionally read from `session.user.organizationId`; only `SUPER_ADMIN` may specify a target `organizationId`.
- **Alternative Considered:** Relying solely on transitive joins through `employee.organization_id` — rejected because direct lookup endpoints (e.g., `timesheet_entry` or `employee_attachment` by ID) become error-prone without a direct tenant column and composite index.

### 3. Repository-Boundary Encryption (`ADR-010`) with Branded `EncryptedString`
- **Decision:** Implement `src/server/crypto/employee-cipher.ts` and `src/server/crypto/key-provider.ts` using `node:crypto` (`aes-256-gcm` + `hkdfSync` + `hmac-sha256`), invoked exclusively at the `employee.repository.ts` boundary with branded `EncryptedString` types and runtime `assertEncryptedPayload()` checks.
- **Rationale:** Keeps Zod validation running on plaintext in the service layer while making plaintext Tier-1 PII writes a compile-time and runtime impossibility. Tenant + record AAD prevents cross-row and cross-org ciphertext swapping.
- **Alternative Considered:** Drizzle `customType` — rejected because `customType.toDriver` lacks access to `organizationId` and `recordId` needed for AAD binding.

### 4. Include `project` & `project_member` Tables in This Migration (`ADR-019` Foundation)
- **Decision:** Create the `project` and `project_member` schema tables in this foundational migration even though the full `/projects` UI ships in a follow-up change.
- **Rationale:** `timesheet_entry.project_id` has a strict `NOT NULL` FK to `project.id`. Creating the table now avoids a breaking migration from free-text `project_name` to `project_id` later.

### 5. Include Soft-Delete Columns (`deleted_at`, `deleted_by`) & Active Filtering Now (`ADR-017`)
- **Decision:** Add `deleted_at`, `deleted_by`, and `(organization_id, deleted_at)` composite indexes to `organization`, `employee_role`, `employee`, `project`, `timesheet`, and `timesheet_entry` now, and enforce `isNull(table.deletedAt)` in all active repository queries.
- **Rationale:** Prevents retroactive schema churn and guarantees active queries are soft-delete-safe before the `/trash` UI and 30-day cron purge are built.

### 6. Server-Derived Timesheet Duration & Overlap Guard
- **Decision:** Require `from_time` (`HH:mm`) and `to_time` (`HH:mm`) on every `timesheet_entry`, compute `duration_minutes` on the server, reject overlapping intervals on the same `work_date` for the same employee, and recalculate `timesheet.total_minutes` transactionally over active (`deleted_at IS NULL`) entries.
- **Rationale:** Guarantees consistent totals and prevents double-logged hours across `ADR-009` dashboards and `ADR-012` exports.

## Risks / Trade-offs

- **[Risk] Missing `EMPLOYEE_ENCRYPTION_KEYS` in existing local/CI environments** → **Mitigation:** Document key generation (`openssl rand -base64 32`) in `.env.example`, validate clearly in `src/lib/env.ts` with actionable startup error messages, and provide deterministic test keys in Vitest setup.
- **[Risk] Cycle creation in `employee_role.parent_role_id` or `employee.manager_employee_id`** → **Mitigation:** Walk ancestor chains transactionally in the service layer before every insert/update and reject any cycle or cross-organization reference.
- **[Risk] Existing `ADMIN`/`USER` rows in dev DB lacking `organization_id`** → **Mitigation:** Keep `user.organization_id` nullable at the SQL column level (since `SUPER_ADMIN` has `NULL`), enforce `NOT NULL` for `ADMIN`/`USER` in application/service validation, and provide a seed/backfill helper for dev databases.

## Migration Plan

1. Add new enums, tables, indexes, and `user.organization_id` in `src/db/schema.ts`.
2. Generate an explicit Drizzle migration (`pnpm db:generate`) and inspect SQL before applying (`pnpm db:migrate`).
3. Configure `EMPLOYEE_ENCRYPTION_KEYS` and `EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID` in `.env.local` and Vercel production environment variables before deploying.
4. Rollback strategy: Migration is strictly additive (new tables + nullable `user.organization_id` column), so rolling back application code does not break existing authentication or settings tables.
