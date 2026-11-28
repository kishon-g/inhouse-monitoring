# Inhouse Monitoring — ADR-016: Audit Log Viewer, Page View Auditing & Audit System Improvements

> Canonical architectural specification for the role-scoped **Audit Log Viewer** (`/settings/audit-logs`), deduplicated **Page View Auditing**, missing security/PII-read audit coverage, actor-snapshot preservation, composite indexing, and compliance export.
>
> **Builds on:** `ADR-001` (TanStack Start + Drizzle ORM + Neon PostgreSQL), `ADR-002` (Better Auth sessions), `ADR-003` (UI Restraint & `shadcn/ui`), `ADR-004` (Trilingual i18n `en`/`ta`/`si`), `ADR-006` (Settings & User Management), `ADR-010` (Zero-PII Audit Logs), `ADR-011` (RBAC Permissions Dashboard), `ADR-012` (Plug-and-Play PDF & Excel Export Engine).

---

## 1. Context & Problem Statement

Inhouse Monitoring already writes immutable `audit_log` entries across beneficiary mutations/exports, user management, settings changes, password recovery, RBAC updates, and support requests (`src/server/audit/audit.service.ts`). However:
1. **No In-App Visibility:** There is no UI to inspect, filter, or export `audit_log` records.
2. **No Page View or PII-Read Trail:** Navigating to sensitive screens (e.g., viewing a decrypted beneficiary profile or downloading a proof letter) and sign-in/sign-out events are not currently captured in `audit_log`.
3. **Deleted Actor Blind Spot:** `audit_log.actor_id` uses `onDelete: "set null"`, so permanently deleting a user erases who performed historical actions.
4. **Role-Scoped Governance Needed:**
   - **`SUPER_ADMIN`** needs full visibility across **all** users' audit logs, plus the ability to drill down into any **specific user's** audit log.
   - **`ADMIN`** should only be able to view their **own** audit logs.
   - **`USER`** should have no access to the Audit Log Viewer.

---

## 2. Role Scoping & RBAC (`ADR-011`)

### 2.1 Access Rules (Enforced Server-Side)
| Role | Access to `/settings/audit-logs` | Scope of Visible Logs | User Filter Dropdown | "View Audit Logs" in All Users |
|---|---|---|---|---|
| `SUPER_ADMIN` | Allowed (locked on) | **All users** (including deleted actors) | Visible (filter by any user) | Visible on every row (including self) |
| `ADMIN` | Allowed (configurable via RBAC) | **Own logs only** (`actorId = session.user.id` forced server-side) | Hidden | Hidden |
| `USER` | Denied (`403 Forbidden`, hidden from sidebar, redirected to `/settings/profile`) | None | N/A | N/A |

- **Server-Side Enforcement:** Even if an `ADMIN` manually passes `?actorId=<otherUserId>` in the URL or server function payload, `listAuditLogs()` and `exportAuditLogs()` **unconditionally override** `actorId = session.user.id` whenever `session.user.role !== "SUPER_ADMIN"`.

### 2.2 New RBAC Feature Keys
Add a new `audit` permission group (`PERMISSION_GROUPS`) with 2 keys in `src/features/permissions/registry.ts` (bringing the registry from 30 to 32 keys):

| Feature Key | Group | Parent Key | `SUPER_ADMIN` | `ADMIN` | `USER` |
|---|---|---|---|---|---|
| `settings.audit_logs.view` | `audit` | — | `true` (`LOCKED_ON`) | `true` (configurable) | `false` (`LOCKED_OFF`) |
| `settings.audit_logs.export` | `audit` | `settings.audit_logs.view` | `true` (`LOCKED_ON`) | `true` (configurable) | `false` (`LOCKED_OFF`) |

---

## 3. Page View Auditing Architecture

### 3.1 Event Format & Zero-PII Guarantee (`ADR-010`)
Every authenticated route navigation under `/_app/*` and `/_settings/*` records:
- `action`: `"page.viewed"`
- `resource`: `"page"`
- `resourceId`: Normalized pathname without query parameters (e.g. `/dashboard`, `/beneficiaries`, `/beneficiaries/new`, `/beneficiaries/<id>`, `/settings/users`, `/settings/audit-logs`).
- `metadata`:
  ```json
  {
    "path": "/beneficiaries/abc123",
    "routeGroup": "app",
    "mode": "view"
  }
  ```
- **Strict Zero-PII Rule:** Query strings (`?search=...`, `?token=...`) are **never** stored in `resourceId` or `metadata` so searched NICs, mobile numbers, or beneficiary names never leak into `audit_log`.

### 3.2 Anti-Spam Deduplication & Fail-Open Behavior
To prevent Neon PostgreSQL bloat from React StrictMode double-mounts, search-param pagination changes, or rapid back/forward navigation:
1. **Pathname-Only Trigger (`usePageViewAudit`):** Mounted once in `_app.tsx` and `_settings.tsx`, fires `recordPageViewFn` only when `location.pathname` (or `mode=edit` vs `view` on `/beneficiaries/$beneficiaryId`) changes—ignoring table pagination, sorting, search typing, and filter changes.
2. **Server-Side 30-Second Deduplication:** Before inserting a `page.viewed` row, the server checks if the same `(actorId, resourceId)` was already logged within the last **30 seconds**; if so, it skips the insert cleanly.
3. **Fail-Open:** Failures in `recordPageViewFn` are swallowed client-side so an audit hiccup never interrupts user navigation.

---

## 4. Audit System Improvements

### 4.1 Preserve Actor Identity After User Deletion (Additive Migration)
Extend `audit_log` in `src/db/schema.ts` with two nullable snapshot columns and two composite indexes:
- `actor_email` (`text`, nullable) — snapshotted at write time so logs remain attributable even if the user is later permanently deleted (`actor_id` becomes `NULL`).
- `actor_role` (`text`, nullable) — captures the actor's role at the time of the event (even if their role changes later).
- **Composite Indexes:**
  - `auditLog_actorId_createdAt_idx` on `(actor_id, created_at DESC)` — fast pagination for `ADMIN` own-logs and `SUPER_ADMIN` per-user drill-down.
  - `auditLog_action_createdAt_idx` on `(action, created_at DESC)` — fast filtering by action/category (especially toggling `page.viewed` on/off).
- Existing historical rows backfill `actor_email` / `actor_role` via a `LEFT JOIN user` in the migration where `actor_id IS NOT NULL`.

### 4.2 Close High-Sensitivity Audit Gaps
In addition to existing mutation logs, add coverage for:
1. **Authentication Events (`src/lib/auth.ts`):**
   - `auth.login` (in `databaseHooks.session.create.after`)
   - `auth.logout` (in `databaseHooks.session.delete.after`)
2. **Sensitive PII Reads:**
   - `beneficiary.viewed` (in `getBeneficiaryDetails`, recording non-PII `beneficiaryCode` only)
   - `beneficiary.attachment.downloaded` (in `/api/beneficiaries/attachments/$attachmentId`, recording `attachmentId`, `beneficiaryId`, and `kind` — never `fileName`)
3. **Audit Self-Governance:**
   - `audit_log.exported` (when a `SUPER_ADMIN` or `ADMIN` exports audit logs, recording `format`, `count`, and active filter summary)

### 4.3 Retention Policy (Operational Hygiene)
Because `page.viewed` events grow faster than mutation events, provide a documented, idempotent pruning script (`scripts/prune-audit-logs.ts`) that operators can run on a schedule:
- Prunes `action = 'page.viewed'` rows older than **90 days** (configurable via `AUDIT_PAGE_VIEW_RETENTION_DAYS`).
- Retains all security, auth, user, RBAC, and beneficiary mutation/export logs indefinitely (or per organization policy, default **365+ days**).

---

## 5. Audit Log Viewer UI (`/settings/audit-logs`)

Follows `ADR-003` restraint and reuses existing table/drawer/export patterns (`ADR-008`, `ADR-012`):

### 5.1 Navigation & Entry Points
- **Settings Sidebar (`src/features/settings/navigation.ts`):** Add an **Audit Logs** item under a dedicated **Security & Audit** (or **Access & Audit**) section for `SUPER_ADMIN` and `ADMIN` (gated by `settings.audit_logs.view`).
- **Quick Per-User Drill-Down (`SUPER_ADMIN` only):** Add a **"View audit logs"** item in the row actions menu of **Settings → All Users** (`/settings/users`) that navigates directly to `/settings/audit-logs?actorId=<userId>` (enabled even on the Super Admin's own row!).

### 5.2 Toolbar & Right-Side Filter Drawer (`ADR-008` Parity)
To match the **All Beneficiaries** table experience and avoid a multi-control inline filter row:
- **Toolbar (`DataTableToolbar`):**
  - Left: Debounced search input (matching `action`, `resource`, `resource_id`, `actor_email`, or `ip_address`) paired with a single **Filters** icon button (`SlidersHorizontal`) wrapped in a `"Filters"` `Tooltip` and displaying an active-filter count badge when count `> 0` (hidden when `0`).
  - Right: **Export** dropdown button (`settings.audit_logs.export`) exporting the currently filtered slice (up to 1,000 rows) to **PDF** or **Excel (`.xlsx`)** via `src/lib/export/` (`ADR-012`).
- **Right-Side Accordion Filter Drawer (`AuditLogFilterDrawer`, `shadcn/ui` `Drawer direction="right"` + single-open collapsible `Accordion` `type="single" collapsible` per `ADR-008`):**
  - Header displays the localized **Filters** title with a superscript active filter count (`<sup>`) when count `> 0` (hidden when `0`), plus a **Clear** action when active.
  1. **Category Preset Select:**
     - `All Activity`
     - `Actions Only` (excludes `page.viewed` for quick security triage)
     - `Page Views` (`page.viewed` only)
     - `Authentication & Security` (`auth.*`, `user.password.*`, `user.two_factor.*`, `user.session.*`)
     - `Beneficiaries` (`beneficiary.*`)
     - `Users & Access Control` (`user.*`, `rbac.*`)
  2. **Action Filter:** Distinct `action` values present in the user's visible audit scope (`getAuditLogFilterOptionsFn`).
  3. **Page Filter:** Distinct visited page paths (`resource = 'page'`, `resource_id`) in the user's visible audit scope.
  4. **User Filter (`SUPER_ADMIN` only):** User selector (with "All users" default, synced with `?actorId=<id>`).
  5. **IP Address & Device Filters:** Distinct `ip_address` selector plus OS/Device selector (`Windows`, `macOS`, `Linux`, `Android`, `iOS`, `ChromeOS`) matched against `user_agent`.
  6. **Date Range Filter:** `From` and `To` shadcn `Calendar` popover pickers disabling future dates and invalid cross-range dates (`From <= To`), plus server-side Zod range validation.
  7. **Drawer Actions:** `Clear`, `Cancel`, and `Apply` controls.

### 5.3 Fixed-Height Table, Bottom Pagination & Detail Drawer
- **Fixed-Height Scrollable Table (`DataTableView` + `DataTablePagination`):** Uses the shared `DataTableHeader`, `DataTableView` (fixed viewport height with sticky header and internal scroll area), and bottom-pinned `DataTablePagination` (default 25 rows, options: 10 / 25 / 50 / 100, newest first):
  1. **Timestamp** (localized date & time via `Intl.DateTimeFormat`)
  2. **Actor** (Name + Email + Role badge; shows *"Deleted user"* badge with snapshotted `actor_email` if `actorId` is `NULL`; hidden for `ADMIN` own-logs)
  3. **Action** (technical action badge)
  4. **Target / Resource** (truncated cell with tooltip, e.g. `beneficiary: <id>`, `page: /beneficiaries`)
  5. **IP Address & Device** (IP + OS parsed via `parseOsFromUserAgent`)
- **Row Detail Drawer (`Sheet`):** Clicking any row (`DataTableView` `onRowClick`) opens a right-side drawer showing full timestamp, actor details, action, resource (with clickable link to `/beneficiaries/$id` when applicable), IP address, raw user-agent, and formatted non-PII `metadata` JSON.

---

## 6. Localization (`ADR-004`)

Add 100% key-parity translations across `src/i18n/locales/{en,ta,si}/settings.json` covering:
- Sidebar navigation label (`Audit Logs`)
- Page title, category labels, filter placeholders, empty states, pagination labels
- Human-readable labels for every audit action key (`beneficiary.created`, `page.viewed`, `auth.login`, etc.)
- Detail drawer field labels and deleted-user badge
- RBAC matrix titles/descriptions for `settings.audit_logs.view` and `settings.audit_logs.export`
- All Users row action **"View audit logs"**

---

## 7. Verification Strategy

1. **Repository & Service Unit Tests (`audit.service.test.ts`):**
   - `SUPER_ADMIN` can query all logs and filter by any specific `actorId`.
   - `ADMIN` is strictly forced to `actorId = session.user.id` even when passing another user's `actorId`.
   - `USER` receives `403 Forbidden`.
   - `recordPageView` strips query strings, deduplicates identical `(actorId, path)` within 30 seconds, and snapshots `actorEmail` / `actorRole`.
   - `exportAuditLogs` enforces `settings.audit_logs.export` and records `audit_log.exported`.
2. **RBAC Tests (`rbac.test.ts`):** Updated for 32 registry keys (`settings.audit_logs.view` and `settings.audit_logs.export` locks & defaults).
3. **Build & Lint:** Drizzle migration generated cleanly, `pnpm build`, `biome check`, and full `pnpm test` green.
