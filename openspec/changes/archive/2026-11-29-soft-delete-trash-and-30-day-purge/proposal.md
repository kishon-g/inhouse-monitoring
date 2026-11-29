# Proposal: Unified Soft Delete, 30-Day Trash, Restore & Automated Purge

## Why

Accidental deletion of core domain records—**Employees**, **Projects**, **Timesheets & Timesheet Entries**, **Employee Roles**, and **Organizations**—disrupts active reporting, payroll, and historical tracking if erased immediately. As specified in `docs/ADR-017-soft-delete-trash-and-30-day-purge.md`, all supported entities should default to a 30-day soft-delete into a tenant-scoped **Trash** (`/trash`), with optional immediate permanent deletion via an unchecked-by-default checkbox, conflict-guarded one-click restore, full audit logging, and automated 30-day permanent cleanup.

## What Changes

- **Database & Active-Record Filtering**: Audit all repositories and services to ensure every non-trash query filters `deleted_at IS NULL`, add `softDeleteTimesheetById` / `softDeleteTimesheetEntryById` (recalculating `timesheet.total_minutes` transactionally), and add `CRON_SECRET` to server environment validation.
- **RBAC (`ADR-011`)**: Add `trash` permission group with `trash.view`, `trash.restore`, and `trash.permanent_delete` (`SUPER_ADMIN` locked on; `ADMIN` & `USER` configurable).
- **Unified Trash Service & `/trash` Workspace**: Add `trash.repository.ts`, `trash.service.ts`, and `src/features/trash/server.ts` with role-scoped listing (`SUPER_ADMIN` all orgs/entities; `ADMIN` own org; `USER` own timesheets/entries), conflict-checked restore for all 6 entity types, and permanent delete with best-effort object storage cleanup.
- **UI & Sidebar (`ADR-003`, `ADR-005`)**: Add **Trash** link at the bottom of `AppSidebar` above the collapse toggle with a `border-t` divider; add reusable `DeleteWithTrashDialog` with unchecked-by-default "Permanently delete" checkbox; wire into Organizations, Employees, Employee Roles, Projects, and Timesheets; build `/trash` page.
- **Automated 30-Day Purge**: Implement `purgeExpiredTrash(30)`, `/api/cron/purge-trash` (Bearer `CRON_SECRET` via `crypto.timingSafeEqual`), `vercel.json` daily cron (`0 2 * * *`), and `scripts/purge-expired-trash.ts` CLI.
- **Audit & Localization (`ADR-004`, `ADR-016`)**: Record `<entity>.trashed`, `<entity>.restored`, `<entity>.permanently_deleted`, and `trash.auto_purged` (`SYSTEM`) events with zero PII; add 100% parity `en`/`ta`/`si` translations in `trash.json`, `dashboard.json`, and `settings.json`.

## Out of Scope

- Soft-deleting `user` accounts (handled by `ADR-006` Danger Zone self-delete/deactivation).
- Soft-deleting `audit_log` or `session_activity` rows.
- Configurable per-organization retention periods (fixed at 30 days per `ADR-017`).

## Applicable ADRs

- `ADR-001` (Tech Stack), `ADR-003` (UI Restraint & `shadcn/ui`), `ADR-004` (Trilingual i18n `en`/`ta`/`si`), `ADR-005` (Dashboard Shell & Sidebar), `ADR-007` (Organizations, Employees & Timesheets), `ADR-008` (Employees Table), `ADR-009` (Role-Based Dashboards), `ADR-010` (Employee PII Encryption), `ADR-011` (RBAC Permissions), `ADR-016` (Audit Log Viewer), `ADR-017` (Unified Soft Delete, 30-Day Trash, Restore & Automated Purge), `ADR-019` (Projects).
