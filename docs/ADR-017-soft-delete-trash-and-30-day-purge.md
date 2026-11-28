# Inhouse Monitoring — ADR-017: Unified Soft Delete, 30-Day Trash (Recycle Bin), Restore & Automated Purge

> Canonical architectural specification for soft-deleting core domain records (**Employees**, **Projects**, **Timesheets & Timesheet Entries**, **Employee Roles**, and **Organizations**) into a 30-day **Trash** workspace (`/trash`), optional immediate permanent deletion via an unchecked-by-default checkbox in delete confirmation dialogs, one-click restore with conflict protection, strict tenant isolation, full audit logging, and automated 30-day permanent cleanup.
>
> **Builds on:** `ADR-001` (TanStack Start + Drizzle ORM + Neon PostgreSQL), `ADR-003` (UI Restraint & `shadcn/ui`), `ADR-004` (Trilingual i18n `en`/`ta`/`si`), `ADR-005` (Dashboard Shell & Sidebar), `ADR-007` (Organizations, Employees & Timesheets), `ADR-008` (Employees Table), `ADR-009` (Role-Based Dashboards), `ADR-010` (Employee PII Encryption), `ADR-011` (RBAC Permissions Dashboard), `ADR-016` (Audit Log Viewer), `ADR-019` (Projects).

---

## 1. Context & Problem Statement

In an organization employee and timesheet monitoring platform, accidentally deleting an employee, a project, a timesheet period, a timesheet entry/log, an employee role, or an organization can disrupt active reporting, payroll, and historical tracking if erased immediately.

Requirements driving this architecture:
1. **Safe Default (30-Day Soft Delete to Trash):** Deleting any supported entity moves it to **Trash** for **30 days**, hiding it from active tables, selectors, dashboards, exports, and attachment downloads while preserving its data and stored files for recovery.
2. **Covered Entities:**
   - **Employees** (`employee`)
   - **Projects** (`project`)
   - **Timesheets** (`timesheet`) & individual **Timesheet Logs / Entries** (`timesheet_entry`)
   - **Employee Roles** (`employee_role`)
   - **Organizations** (`organization` — `SUPER_ADMIN` only)
3. **Explicit Permanent Delete Control:** Delete confirmation dialogs (single and bulk) include a **"Permanently delete"** checkbox that is **unchecked by default**. Only when checked (and authorized by RBAC) is the record permanently erased immediately instead of moved to Trash.
4. **Sidebar Trash Placement:** **Trash** is placed at the bottom of the main application sidebar (`AppSidebar`), directly above the sidebar expand/collapse button with a horizontal divider (`border-t`) between them.
5. **Restore & Manual Permanent Delete from Trash:** Users with Trash access (`/trash`) can inspect soft-deleted records within their authorized scope (showing entity type, remaining days before auto-purge), **Restore** individual or multiple records (guarded against uniqueness/parent conflicts), or **Delete permanently** ahead of schedule.
6. **Automated 30-Day Purge:** Any record remaining in Trash past **30 days** is automatically and permanently deleted (including stored avatars/logos/documents in object storage) by a scheduled job.
7. **Full Audit Trail (`ADR-016`):** Soft-delete, restore, manual permanent delete, and automated 30-day purge events are all recorded in `audit_log`.

---

## 2. Database Schema & Active-Record Filtering

### 2.1 Additive Soft-Delete Columns & Indexes (`src/db/schema.ts`)
Every soft-deletable table (`organization`, `employee_role`, `employee`, `project`, `timesheet`, `timesheet_entry`) MUST include:
- `deleted_at` (`timestamp`, nullable, default `NULL`) — `NULL` means active; non-null means soft-deleted in Trash.
- `deleted_by` (`text`, nullable, FK → `user.id` with `onDelete: "set null"`) — tracks which user moved the record to Trash.
- Composite index `({table}_org_deletedAt_idx)` on `(organization_id, deleted_at)` (and `(deleted_at)` on `organization`) for fast active-only queries (`deleted_at IS NULL`) and expired-trash purge scans (`deleted_at <= cutoff`).

### 2.2 Active-Only Filtering Across All Standard Queries
Every non-trash query across repositories and services MUST include `isNull(table.deletedAt)`:
- **Employees:** `listEmployees`, `getEmployeeFilterOptions`, `getEmployeeDetails`, `getEmployeesForExport`, employee selectors in Project assignment (`ADR-019`), and attachment download routes (return `404` if parent employee has `deletedAt IS NOT NULL`).
- **Projects:** `listProjects`, `getProjectDetails`, timesheet project dropdown selectors, and dashboard project aggregations.
- **Timesheets & Entries:** `listTimesheets`, `getTimesheetDetails`, `getTimesheetsForExport`, and all `ADR-009` worked-hours aggregations.
  - When an individual `timesheet_entry` is soft-deleted or restored, the parent `timesheet.total_minutes` is recalculated transactionally over active (`deletedAt IS NULL`) entries.
- **Employee Roles & Organizations:** Excluded from active dropdowns, filters, and dashboard KPIs while in Trash.

---

## 3. Tenant-Scoped Trash Visibility & RBAC (`ADR-011`)

### 3.1 Role Scoping in `/trash`
| Role | Visible Trashed Entities | Scope |
|---|---|---|
| **`SUPER_ADMIN`** | `Organizations`, `Employees`, `Projects`, `Timesheets / Logs`, `Employee Roles` | All organizations (filterable by Organization & Entity Type) |
| **`ADMIN`** | `Employees`, `Projects`, `Timesheets / Logs`, `Employee Roles` | **Own `organization_id` only** |
| **`USER` (Employee)** | Own `Timesheets / Logs` (draft/rejected timesheets or entries deleted by the employee) | **Own `employee_id` within own `organization_id` only** |

### 3.2 RBAC Permissions (`src/features/permissions/registry.ts`)
| Feature Key | Group | `SUPER_ADMIN` | `ADMIN` | `USER` |
|---|---|---|---|---|
| `trash.view` | `trash` | `true` (locked on) | `true` (configurable) | `true` (own timesheets only, configurable) |
| `trash.restore` | `trash` | `true` (locked on) | `true` (configurable) | `true` (own timesheets only, configurable) |
| `trash.permanent_delete` | `trash` | `true` (locked on) | `true` (configurable) | `false` (configurable) |

---

## 4. Restore Conflict Protection

Before clearing `deleted_at = NULL` during a **Restore**, the server validates referential and uniqueness invariants within the same `organization_id`:
1. **Employee Restore:** Checks that `employee_code` (within org) and `work_email` (if login account re-linked) do not collide with an active employee, and that the parent `organization` is active (`deletedAt IS NULL`).
2. **Project Restore:** Checks that `project_code` and `name` do not collide with an active project in the same organization.
3. **Timesheet Restore:** Checks that no active timesheet already exists for `(organization_id, employee_id, period_start, period_end)` and that the owning `employee` is active.
4. **Timesheet Entry (Log) Restore:** Checks that the parent `timesheet` is active (and not locked as `APPROVED` unless restored by an org `ADMIN`), checks for time-range overlap (`from_time`–`to_time`) on the same `work_date`, clears `deleted_at`, and recalculates `timesheet.total_minutes`.
5. **Employee Role Restore:** Checks that `name` (and `code` if set) does not collide with an active role in the same organization.
6. **Organization Restore (`SUPER_ADMIN`):** Checks `slug` uniqueness among active organizations.

Any conflict rejects the restore with a typed domain error and a localized toast explaining the conflict.

---

## 5. UI Flows & Sidebar Placement (`ADR-003`)

1. **Sidebar Placement (`src/components/layout/app-sidebar.tsx`):**
   Anchor a footer container (`mt-auto`) containing:
   - **Trash** nav link (`/trash`, `Trash2` icon, gated by `trash.view`, with tooltip when collapsed).
   - Horizontal divider (`border-t border-border`).
   - Existing **Expand / Collapse Sidebar** icon button (`PanelLeftOpen` / `PanelLeftClose`).
2. **Delete Confirmation Dialogs:**
   - Default copy explains the record(s) will move to **Trash** and be permanently deleted after **30 days**.
   - When caller has `trash.permanent_delete`, render an **unchecked-by-default** `Checkbox` labeled **"Permanently delete"** (reset to unchecked whenever the dialog closes). Checking it switches the warning copy to irreversible deletion and updates the confirm CTA to **"Delete permanently"**.
3. **Trash Page (`/trash`):**
   - Entity-type filter tabs (`All`, `Employees`, `Projects`, `Timesheets`, `Roles`, plus `Organizations` for `SUPER_ADMIN`) and Organization filter (`SUPER_ADMIN` only).
   - Server-side paginated table (newest deleted first) with columns: Checkbox, **Type** badge, **Identifier / Name** (e.g., `EMP-0001`, `PRJ-0001`, Timesheet period/date), **Organization** (`SUPER_ADMIN` only), **Deleted By**, **Deleted At**, **Expires In** (`N days left`, warning badge when `<= 5 days`), and **Actions** (**Restore**, **Delete permanently**).
   - Bulk toolbar actions: **Restore (n)** and **Delete permanently (n)** (with `AlertDialog` confirmation).

---

## 6. Automated 30-Day Permanent Purge

### 6.1 Shared Purge Service (`purgeExpiredTrash`)
`purgeExpiredTrash(retentionDays = 30)` in `src/server/services/trash.service.ts`:
1. Computes `cutoff = now - retentionDays * 24h`.
2. Finds all rows across `timesheet_entry`, `timesheet`, `project`, `employee`, `employee_role`, and `organization` where `deletedAt IS NOT NULL AND deletedAt <= cutoff` (purging child entities cleanly before parent entities).
3. Hard-deletes expired rows transactionally, deletes associated R2/Neon Object Storage files (avatars, employee documents, organization logos) via best-effort `Promise.allSettled`, and appends a `trash.auto_purged` entry to `audit_log` (`actorId: null`, `actorRole: "SYSTEM"`, `metadata: { retentionDays, purgedCountsByEntity, deletedStorageObjectCount }`).

### 6.2 Execution Triggers
1. **Vercel Cron Job (`vercel.json` + `src/routes/api/cron.purge-trash.ts`):**
   - Daily schedule `0 2 * * *` (02:00 UTC) targeting `/api/cron/purge-trash`.
   - Protected by `Authorization: Bearer ${CRON_SECRET}` (validated via `crypto.timingSafeEqual`; returns `503` if unconfigured and `401` on mismatch).
2. **Standalone CLI (`scripts/purge-expired-trash.ts`):**
   - Invokes `purgeExpiredTrash()` directly for local testing, manual execution, or external schedulers.

---

## 7. Audit Log Events (`ADR-016`)

| Action | Trigger | Key Metadata (Zero PII) |
|---|---|---|
| `<entity>.trashed` | Soft delete (single or bulk) | `{ organizationId, entityType, bulk?, count, recordCodes, retentionDays: 30 }` |
| `<entity>.restored` | Restore from Trash (single or bulk) | `{ organizationId, entityType, bulk?, count, recordCodes }` |
| `<entity>.permanently_deleted` | Permanent delete (checkbox checked or from Trash) | `{ organizationId, entityType, bulk?, count, recordCodes, deletedStorageCount, fromTrash }` |
| `trash.auto_purged` | Automated 30-day purge cron / CLI | `{ retentionDays, purgedCountsByEntity, deletedStorageObjectCount }` |

*(Where `<entity>` is `employee`, `project`, `timesheet`, `timesheet_entry`, `employee_role`, or `organization`.)*

---

## 8. Localization (`ADR-004`) & Verification

- **Localization:** 100% key parity across `en`, `ta`, and `si` in `dashboard.json` (`nav.trash`), `trash.json` (entity tabs, columns, days-remaining badges, restore conflict toasts, permanent-delete dialogs), and `settings.json` (RBAC labels).
- **Verification (`Vitest`):** Unit/integration tests covering soft-delete, tenant-scoped Trash listing, restore conflict guards (duplicate codes, overlapping timesheet entries, parent active checks), `timesheet.total_minutes` recalculation on entry soft-delete/restore, permanent delete + storage object cleanup, and `purgeExpiredTrash(30)`.
