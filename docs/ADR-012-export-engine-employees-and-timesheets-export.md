# Inhouse Monitoring — ADR-012: Plug-and-Play PDF & Excel Export Engine, Employees Export & Employee Timesheets Export

> Canonical architectural specification for the reusable, plug-and-play client-side **PDF** (`@react-pdf/renderer` + `@ag-media/react-pdf-table`) and **Excel (`.xlsx`)** (`exceljs`) export engine, and its domain integrations across **All Employees** (`/employees`) and **Timesheets** (`/timesheets`)—allowing every employee to export their own timesheets and admins to export organization employees and team timesheets.
>
> **Builds on:** `ADR-001` (TanStack Start + Drizzle + Neon + Zod + Vitest), `ADR-003` (UI Restraint & Mobile Responsiveness), `ADR-004` (Trilingual i18n `en`/`ta`/`si`), `ADR-006` (Immutable Audit Logging), `ADR-007` (Organization, Employee & Timesheet Data Model), `ADR-008` (All Employees Table & Custom Columns), `ADR-010` (Employee PII Encryption), `ADR-011` (RBAC Permissions Dashboard), `ADR-019` (Projects).

---

## 1. Context & Problem Statement

Organizations, administrators, and individual employees need clean, printable **PDF** reports and spreadsheet-ready **Excel (`.xlsx`)** files for payroll reconciliation, project billing, HR records, and personal work logs:

1. **Reusability (Plug-and-Play):** Export logic must live in a domain-agnostic engine (`src/lib/export/`) reused across Employees, Timesheets, Audit Logs (`ADR-016`), and future tables.
2. **Employee Self-Service Timesheet Export:** Every employee (`USER`, as well as an `ADMIN` who is also an employee) MUST be able to export **their own timesheets** (single period or filtered/selected periods) to **PDF** or **Excel (`.xlsx`)**.
3. **Admin Organization Export:** Organization `ADMIN`s (strictly scoped to their `organization_id`) and `SUPER_ADMIN`s (across organizations) can export selected **Employee** records (honoring Custom Columns from `ADR-008`) and **Team/Organization Timesheets**.
4. **Adaptive PDF Layouts:**
   - **Single Employee Record (`rows.length === 1`)** → structured text Employee Dossier (no grid table).
   - **Multiple Employee Records (`rows.length > 1`)** → `@ag-media/react-pdf-table` table layout.
   - **Timesheet Export (Single or Multi-Period)** → structured Timesheet Report header (Employee, Organization, Period, Status, Total Hours) + `@ag-media/react-pdf-table` daily entries table (`Date`, `From`, `To`, `Duration`, `Project`, `Type of Work`, `Description`) + summary footer.
5. **English-Only Exported Documents (For Now):** Exported PDF and Excel files render strictly in **English** using bundled `NotoSans` (`Regular` & `Bold`) fonts for clean print output, while all in-app buttons, menus, and toasts remain trilingual (`ADR-004`).

---

## 2. Decision: PDF & Excel Technology Stack

- **PDF (`@react-pdf/renderer` + `@ag-media/react-pdf-table`):** Lazily imported (`await import("#/lib/export/pdf-engine")`) strictly on client-side click so SSR/Nitro and initial route bundles stay unaffected. Produces crisp selectable vector text, repeating headers (`<TH fixed>`), and fixed simple header/footer with `Page X of Y`.
- **Excel (`.xlsx` via `exceljs`):** Lazily imported client-side on export click. Preserves leading zeros on employee codes/phones (`numFmt = "@"`), supports vertically merged cells for grouped rows, frozen bold header rows (`ySplit: 1`), thin cell borders, text wrapping, and auto-fit column widths.

---

## 3. Plug-and-Play Export Architecture (`src/lib/export/`)

```text
src/lib/export/
├── types.ts          # Generic contracts (ExportColumnDef, ExportSectionDef, ExportDocumentConfig)
├── excel-engine.ts   # Lazy-loaded exceljs .xlsx builder with cell merging & text-typed formatting
├── pdf-engine.tsx    # Lazy-loaded @react-pdf/renderer + @ag-media/react-pdf-table engine
├── pdf-fonts.ts      # Static NotoSans-Regular / NotoSans-Bold font registration
├── download.ts       # Blob download helper & safe filename sanitizer
└── index.ts          # Public plug-and-play facade: exportData(format, config)

src/components/shared/
└── export-menu.tsx   # Reusable <ExportDropdownButton /> and <ExportSubMenu />

src/features/employees/export/
└── employee-export-adapter.ts    # Maps Employee records + Custom Columns → ExportDocumentConfig

src/features/timesheets/export/
└── timesheet-export-adapter.ts   # Maps Timesheet periods + entries → ExportDocumentConfig
```

---

## 4. Domain Integration 1: Employees Export (`/employees`)

### 4.1 Excluded Columns & Custom Columns Parity
Even when enabled in the **Custom Columns** drawer (`ADR-008`), these columns are always excluded from exports:
- `actions` (UI kebab menu)
- `attachmentCount` (document count / binary attachments)
- `createdAt`, `updatedAt` (system audit timestamps)

All remaining visible columns from `inhouse_monitoring_employees_columns_v1` are exported in their exact user-configured order. If zero exportable columns are visible, show a localized warning toast instead of generating an empty file.

### 4.2 Entry Points & PDF Modes
1. **Table Toolbar (`/employees`):** `[ Export ▾ ]` placed immediately left of **Custom Columns** (disabled until `>= 1` checkbox is ticked; displays `Export (n)`).
   - 1 row selected → **A4 Portrait** structured text Employee Dossier (no grid table).
   - `> 1` rows selected → **A4 Landscape** (`> 5` cols) or **A4 Portrait** (`<= 5` cols) `@ag-media/react-pdf-table` grid.
2. **Row Kebab Menu (`MoreVertical`):** `View`, `Edit`, `Export → PDF | Excel`, `Delete`.
3. **Employee View Mode (`/employees/$employeeId`):** `[ Export ▾ ]` in the top header next to the `employeeCode` badge (strictly hidden in `add` and `edit` modes).
4. **Default Filenames:** `employee-EMP-0001-YYYY-MM-DD.{pdf|xlsx}` (single) or `employees-export-YYYY-MM-DD.{pdf|xlsx}` (bulk).

---

## 5. Domain Integration 2: Timesheets Export (`/timesheets`)

### 5.1 Employee Self-Service & Admin Scope
- **Employee (`USER` & Admin-as-Employee):** Can export **their own timesheets** directly from:
  1. **Timesheet Detail View (`/timesheets/$timesheetId`):** `[ Export ▾ ]` (`PDF` / `Excel`) in the page header.
  2. **My Timesheets Table (`/timesheets`):** Row kebab menu `Export → PDF | Excel`, or selecting 1+ timesheet periods via checkboxes → toolbar `[ Export ▾ ]`.
- **Organization `ADMIN`:** Can export their own timesheets **and** any employee's / team's timesheets strictly within `session.user.organizationId` (e.g., filtered by employee, project, work type, status, or date range).
- **`SUPER_ADMIN`:** Can export timesheets across any organization.

### 5.2 Exported Timesheet Columns & Layout
Every exported timesheet includes:
- **Document Header Metadata:** Employee Name, Employee Code (`EMP-0001`), Organization Name, Period (`YYYY-MM-DD` to `YYYY-MM-DD`), Timesheet Status (`Draft` / `Submitted` / `Approved` / `Rejected`), Total Logged Hours (`tabular-nums`), and Approval Info (`Reviewed by`, `Reviewed at` when approved).
- **Entry Columns (aligned with `ADR-007` & `ADR-019`):**
  1. **Date** (`workDate`, `YYYY-MM-DD`)
  2. **From Time** (`fromTime`, `HH:mm`)
  3. **To Time** (`toTime`, `HH:mm`)
  4. **Duration** (formatted hours/minutes, e.g., `2h 30m` / `2.50h`)
  5. **Project** (`project.name` + optional `project.projectCode`)
  6. **Type of Work** (`Development`, `QA`, `Design`, `Meeting`, `Support`, `Documentation`, `Generic`, `Other`)
  7. **Description** (`description`)
- **Totals Row:** Bottom summary row displaying total hours logged across all included entries (and optional breakdown by Project / Type of Work in PDF summary footer).
- **Default Filenames:**
  - Single timesheet: `timesheet-EMP-0001-YYYY-MM-DD-to-YYYY-MM-DD.{pdf|xlsx}`
  - Multi-timesheet export: `timesheets-export-YYYY-MM-DD.{pdf|xlsx}`

---

## 6. Shared Simple PDF Header & Footer (All Exports)

Both Employee and Timesheet PDFs share the fixed header and footer (`<View fixed>`):
- **Header:** Left = `Inhouse Monitoring · <Document Title>`; Right = `YYYY-MM-DD HH:mm · <Subtitle>` with subtle `0.5pt` bottom rule.
- **Footer:** Left = `Generated by: <User Name>`; Right = `Page X of Y` with subtle `0.5pt` top rule.

---

## 7. Server Layer, RBAC (`ADR-011`) & Audit Logging (`ADR-016`)

### 7.1 Server Functions
- **`getEmployeesForExportFn`** (`POST`): Enforces `requirePermission("employees.export")` + strict `organization_id` scoping, loads & decrypts requested employee rows (`ADR-010`), excludes attachments, and logs `employee.exported` in `audit_log`.
- **`getTimesheetsForExportFn`** (`POST`):
  - If exporting own timesheets (`employeeId === currentEmployee.id`): enforces `requirePermission("timesheets.export.own")` + `organization_id` scoping.
  - If exporting another employee's timesheets: enforces `requirePermission("timesheets.export.org")` + `organization_id` scoping (or `SUPER_ADMIN` cross-org access).
  - Loads timesheets joined with `timesheet_entry` and `project`, verifies every record belongs to the authorized scope, and logs `timesheet.exported` (`{ organizationId, format, source, count, employeeCodes }`) in `audit_log`.

### 7.2 RBAC Feature Registry (`ADR-011`)
| Group | `FeatureKey` | Parent Key | `SUPER_ADMIN` | `ADMIN` | `USER` |
|---|---|---|---|---|---|
| **Employees** | `employees.export` | `employees.list.view` | ON | ON | OFF |
| **Timesheets** | `timesheets.export.own` | `timesheets.view.own` | ON | ON | **ON** |
| **Timesheets** | `timesheets.export.org` | `timesheets.view.org` | ON | ON | OFF |

---

## 8. AI Agent Rules

AI coding agents implementing or extending `ADR-012` MUST:
1. Keep PDF (`@react-pdf/renderer` + `@ag-media/react-pdf-table`) and Excel (`exceljs`) generation inside the domain-agnostic `src/lib/export/` module, lazily imported client-side.
2. Allow **every employee** (`USER` and Admin-as-Employee) to export their own timesheets (`timesheets.export.own`), while strictly blocking employees from exporting other employees' timesheets server-side (`403 Forbidden`).
3. Include all 6 required timesheet entry fields (`Date`, `From Time`, `To Time`, `Project`, `Type of Work`, `Description`) plus derived `Duration` and `Total Hours` in both PDF and Excel exports.
4. Enforce `organization_id` scoping, record `employee.exported` and `timesheet.exported` in `audit_log`, and maintain 100% trilingual UI key parity (`en`, `ta`, `si`) while generating exported documents in English.
