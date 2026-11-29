# Design: Unified Soft Delete, 30-Day Trash, Restore & Automated Purge

## Architecture Overview

1. **Schema & Active Filtering**: `organization`, `employee_role`, `employee`, `project`, `timesheet`, and `timesheet_entry` already carry `deleted_at`, `deleted_by`, and `*_deletedAt_idx` indexes. All non-trash queries filter `isNull(table.deletedAt)`.
2. **RBAC**: `FEATURE_PERMISSION_REGISTRY` adds `trash.view`, `trash.restore`, and `trash.permanent_delete` under `trash`.
3. **Trash Repository & Service**: `src/server/repositories/trash.repository.ts` and `src/server/services/trash.service.ts` implement role-scoped paginated listing, transactional conflict-guarded restore for all 6 entity types, hard-delete with best-effort `Promise.allSettled` storage cleanup, and `purgeExpiredTrash(30)`.
4. **Delete Dialog & Sidebar**: `DeleteWithTrashDialog` renders an unchecked-by-default "Permanently delete" checkbox when `trash.permanent_delete` is enabled. `AppSidebar` anchors Trash above the collapse toggle with a `border-t` divider.
5. **Automation**: `/api/cron/purge-trash` (daily `0 2 * * *` in `vercel.json`) validates `CRON_SECRET` with `crypto.timingSafeEqual` over SHA-256 digests and calls `purgeExpiredTrash(30)`. `scripts/purge-expired-trash.ts` provides a standalone CLI.
