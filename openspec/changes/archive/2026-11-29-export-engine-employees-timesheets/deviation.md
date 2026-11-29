# Deviations: Export Engine, Employees Export & Timesheets Export

1. **RBAC Parent Keys:** `ADR-012` §7.2 references `timesheets.view.own` and `timesheets.view.org` as parent keys. In `src/features/permissions/registry.ts`, the existing parent keys are `timesheets.own.manage` and `timesheets.review`, so `timesheets.export.own` and `timesheets.export.org` use those existing keys as their `parentKey`.
2. **Timesheets UI Entry Points:** `ADR-012` §5.1 mentions `/timesheets/$timesheetId` alongside `/timesheets`. The application currently implements timesheets on `/timesheets` without a separate `/timesheets/$timesheetId` detail route, so per-timesheet and multi-timesheet exports are wired directly on `/timesheets` in both **My Timesheets** and **Approvals**.
