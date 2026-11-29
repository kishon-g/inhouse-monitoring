# Tasks: Unified Soft Delete, 30-Day Trash, Restore & Automated Purge

## Database
- [x] Audit active-record `isNull(table.deletedAt)` filtering across all repositories
- [x] Add `softDeleteTimesheetById`, `softDeleteTimesheetEntryById`, `hardDeleteTimesheetById`, `hardDeleteTimesheetEntryById` with transactional `total_minutes` recalculation
- [x] Add `CRON_SECRET` to `src/lib/env.ts`

## Server
- [x] Add `trash.view`, `trash.restore`, `trash.permanent_delete` to `src/features/permissions/registry.ts` and `settings.access-control.tsx`
- [x] Create `src/features/trash/schemas.ts`, `src/server/repositories/trash.repository.ts`, `src/server/services/trash.service.ts`, and `src/features/trash/server.ts`
- [x] Update organization, employee, employee role, project, and timesheet delete flows to support `permanent?: boolean`
- [x] Create `src/routes/api/cron.purge-trash.ts`, update `vercel.json`, and create `scripts/purge-expired-trash.ts`

## UI
- [x] Add Trash link above collapse toggle with `border-t` divider in `src/components/layout/app-sidebar.tsx`
- [x] Create `src/components/shared/delete-with-trash-dialog.tsx` and wire into Organizations, Employees, Projects, and Timesheets
- [x] Create `src/routes/_app/trash.tsx` with entity tabs, org filter, bulk restore/permanent delete, and conflict error toasts
- [x] Add `en`/`ta`/`si` translations in `trash.json`, `dashboard.json`, `settings.json`, `timesheets.json`

## Verification
- [x] Add `src/server/services/trash.service.test.ts` and `src/routes/api/cron.purge-trash.test.ts`
- [x] Run `pnpm test`, `pnpm check`, `npx tsc --noEmit`, and `pnpm build`
