# Inhouse Monitoring — ADR-008: All Employees Data Table, Readable ID & Filtering

> Canonical architectural specification for the `/employees` (**All Employees**) data table, human-readable per-organization Employee ID (`EMP-0001`), server-side sorting & pagination, row kebab actions, search bar filtering, right-side accordion filter drawer, and right-side custom columns drawer.
>
> **Builds on:** `ADR-001` (TanStack Start + Drizzle + Neon + TanStack Table), `ADR-003` (UI Restraint & Mobile Responsiveness), `ADR-004` (Trilingual i18n `en`/`ta`/`si`), `ADR-005` (`/employees` route & fixed-height Dashboard Shell), `ADR-006` (RBAC, 2-step `ConfirmActionDialog`, Immutable Audit Logging), `ADR-007` (Multi-Organization, Employee & Timesheet Data Model).

---

## 1. Purpose & Scope

Platform `SUPER_ADMIN`s and organization `ADMIN`s need a fast, structured, horizontally scrollable data table on `/employees` (**All Employees**) to browse, search, sort, filter, and act on employee records—while strictly enforcing `organization_id` tenant isolation (`ADR-007`).

---

## 2. Human-Readable Employee ID (`employee_code`)

`ADR-007` defines `employee.id` as an internal random primary key (`text`). To provide a readable, speakable, and sortable identifier for every employee within an organization:

1. **Per-Organization Unique Code (`src/db/schema.ts`):**
   - `employeeCode: text("employee_code").notNull()` with a composite unique index on `(organization_id, employee_code)`.
   - Auto-generated per organization as **`EMP-0001`**, **`EMP-0002`**, ..., **`EMP-9999`** (expanding naturally beyond 4 digits when needed, e.g., `EMP-10000`), while optionally allowing an organization `ADMIN` to provide a custom company code (e.g., `ENG-042`).
2. **Display Style:**
   - Rendered in uniform `text-sm font-medium tabular-nums` as the first data column right after the Select and Actions columns.

---

## 3. All Employees Table Architecture (`/employees`)

### 3.1 Layout & Scrolling
- Preserves the exact viewport-locked table shell (`ADR-005`): the page title (**All Employees**), toolbar (Search + Filter button + Custom Columns + Delete), and pagination footer stay fixed while the table container uses shadcn `ScrollArea` with a vertical scrollbar and a **top-mounted horizontal `<ScrollBar orientation="horizontal" />`** positioned cleanly above the sticky `<thead>` so users can pan wide columns without scrolling to the bottom.
- All table data cells share a uniform `text-sm` sans-serif font (with `tabular-nums` on employee codes, phone numbers, dates, and weekly hours). Text-heavy columns (employee name, work email, job title, department, work location, reporting manager) enforce controlled max-widths with `truncate` and a tooltip showing the full value on hover/focus so long values never break row height or alignment.

### 3.2 Columns & Ordering
All data columns are **sortable** (default sort: **`employeeCode ASC`**; ascending/descending toggle via centered `text-sm` column header button with right-aligned sort indicator icon).

| # | Column | Field / Source | Sortable | Notes |
|---|---|---|---|---|
| 1 | **Select** | — | No | Row selection `Checkbox` (with header select-all / indeterminate checkbox) |
| 2 | **Actions** | — | No | Kebab menu icon (`MoreVertical`) opening a popover with **View**, **Edit**, and **Delete** |
| 3 | **Employee ID** | `employeeCode` | Yes | Default sort (`employeeCode ASC`); readable per-org ID (`EMP-0001`), `font-medium tabular-nums` |
| 4 | **Employee** | `firstName` + `lastName` + `avatarStorageKey` | Yes | Leading compact `Avatar` thumbnail + full name; truncated with full-value tooltip |
| 5 | **Organization** | `organizationName` | Yes | **Visible to `SUPER_ADMIN` only**; omitted for `ADMIN` / `USER` (who are strictly scoped to their own organization) |
| 6 | **Work Email** | `workEmail` | Yes | Truncated with full-value tooltip |
| 7 | **Primary Phone** | `primaryPhone` | Yes | Center-aligned `text-sm tabular-nums` |
| 8 | **Employee Role** | `employeeRoleName` | Yes | Center-aligned organizational role label (e.g., `Manager`, `Team Lead`, `Software Engineer`) |
| 9 | **System Role** | `systemRole` | Yes | Center-aligned badge (`ADMIN` or `USER`), highlighting Admin-as-Employee accounts |
| 10 | **Department** | `department` | Yes | Center-aligned; `—` when empty; truncated with tooltip |
| 11 | **Job Title** | `jobTitle` | Yes | Truncated with full-value tooltip |
| 12 | **Reporting Manager** | `managerFullName` | Yes | Center-aligned; `—` when none; truncated with tooltip |
| 13 | **Employment Type** | `employmentType` | Yes | Center-aligned localized enum (`Full Time`, `Part Time`, `Contract`, `Intern`, `Freelance`) |
| 14 | **Work Mode** | `workMode` | Yes | Center-aligned localized enum (`Onsite`, `Remote`, `Hybrid`) |
| 15 | **Status** | `employmentStatus` | Yes | Center-aligned semantic badge (`Active`, `Probation`, `On Leave`, `Suspended`, `Terminated`) |
| 16 | **Hire Date** | `hireDate` | Yes | Center-aligned formatted date (`tabular-nums`) |
| 17 | **Work Location** | `workLocation` | Yes | Center-aligned; `—` when empty; truncated with tooltip |
| 18 | **Weekly Hours** | `weeklyHoursTarget` | Yes | Center-aligned `tabular-nums` (e.g., `40h`) |
| 19 | **Documents** | `attachmentCount` | Yes | Center-aligned; `—` when `0`; `1` + `File` or `n` + `Files`, plus `ArrowUpRight` button opening right-side preview `Drawer` (Download for files; Download + Fullscreen lightbox for images) |
| 20 | **Created At** | `createdAt` | Yes | Center-aligned creation date (`tabular-nums`) |
| 21 | **Modified At** | `updatedAt` | Yes | Center-aligned last modified date (`—` when unmodified) |

### 3.3 Row Actions Kebab Menu
- Renders a compact icon-only `<Button variant="ghost" size="icon">` with `MoreVertical` (`aria-label` localized).
- Clicking opens a `Popover` (or `DropdownMenu`) listing 3 actions:
  1. **View** — navigates to `/employees/$employeeId`, rendering the reusable `EmployeeForm` (`mode="view"`) with a shadcn `Breadcrumb` (`All Employees > Employee Name` + right-aligned `employeeCode` badge), the left section sidebar and single-open accordion, read-only fields, and bottom **Back** + **Edit** actions.
  2. **Edit** — navigates to `/employees/$employeeId?mode=edit` (also reachable via the bottom **Edit** button in View mode), switching `EmployeeForm` into `mode="edit"` to update employee details, role/manager assignment, avatar, and attachments via `updateEmployeeFn` with `employee.updated` audit logging.
  3. **Delete** — styled in `text-destructive`; opens a confirmation dialog (`ConfirmActionDialog` / `AlertDialog`) and soft-deletes (moves to Trash) or permanently deletes the employee record according to RBAC permissions, cleans up stored attachments on permanent delete, and logs the action in `audit_log`.

### 3.4 Pagination Bar & Empty State (Below / Inside Table)
- **Server-side pagination** powered by TanStack Query + TanStack Start server function (`listEmployeesFn`) rendered with shadcn `Pagination` (`src/components/ui/pagination.tsx`).
- **Default page size:** **20 rows** per page.
- **Page size selector:** `<Select>` offering **10**, **20**, **50**, or **100** rows per page (changing page size resets to page 1).
- **Page count & summary:** Uniform `text-sm` typography displaying current page range (`1 - 20 of 99 rows`) and `Page X of Y`, with balanced `pt-6` top spacing matching `<main>` bottom padding.
- **Navigation buttons:** Previous, page numbers / ellipsis, and Next controls with proper disabled states.
- **Empty State:** Rendered using shadcn `Empty` (`src/components/ui/empty.tsx`) both when no employees exist yet (with a CTA to `/employees/new`) and when search/filters return zero results (with a CTA to clear filters).

---

## 4. Search Bar, Right-Side Accordion Filter Drawer & Custom Columns Drawer

### 4.1 Toolbar Above Table
- Left-aligned **Search bar** (`Input` with leading `Search` icon and clear button) performing debounced server-side case-insensitive search across:
  - `employeeCode`
  - `firstName` & `lastName` (full name)
  - `workEmail`
  - `primaryPhone` & `secondaryPhone`
  - `jobTitle`
  - `department`
  - `employeeRoleName`
  - `workLocation`
  - `organizationName` *(when caller is `SUPER_ADMIN`)*
- Immediately next to the search bar: a **Filter icon button** (`SlidersHorizontal` icon) wrapped in a shadcn `Tooltip` showing **"Filters"** (localized), displaying a small active filter count badge when count `> 0` (hidden when `0`).
- Right-aligned toolbar actions: **Custom Columns** button (`variant="outline"`, opening the right-side Custom Columns drawer) placed immediately to the left of the **Delete** button (`variant="destructive"`), which stays disabled until one or more rows are selected via the leading checkbox column, displays the selected count as **`Delete (n)`**, and opens a confirmation `AlertDialog` before bulk-deleting selected rows and recording `employee.deleted` / `employee.trashed` in `audit_log`.

### 4.2 Right-Side Filter Drawer (`Drawer direction="right"`)
- Clicking the Filter icon opens a right-side shadcn `Drawer` (`direction="right"`) with:
  - Header: localized **Filters** title with a superscript active filter count (`<sup>`) shown only when count `> 0` (omitted when `0`), plus a subtle **Clear all** action when filters are active.
  - Scrollable body containing single-open collapsible **Accordion** sections (`type="single" collapsible` — expanding one section automatically collapses the previously expanded one):
    1. **Organization** *(visible to `SUPER_ADMIN` only — multi-select checkboxes populated from active organizations, with quick search inside long lists)*.
    2. **Employee Role** *(multi-select checkboxes populated from distinct `employee_role` records within the scoped organization)*.
    3. **Department** *(multi-select checkboxes from distinct departments within the scoped organization)*.
    4. **Employment Status** *(multi-select checkboxes: `ACTIVE`, `PROBATION`, `ON_LEAVE`, `SUSPENDED`, `TERMINATED`)*.
    5. **Employment Type** *(multi-select checkboxes: `FULL_TIME`, `PART_TIME`, `CONTRACT`, `INTERN`, `FREELANCE`)*.
    6. **Work Mode** *(multi-select checkboxes: `ONSITE`, `REMOTE`, `HYBRID`)*.
    7. **System Role** *(multi-select checkboxes: `ADMIN`, `USER` — allows filtering Admin-as-Employee accounts)*.
  - Sticky drawer footer at the bottom with two buttons:
    - **Cancel** (`variant="outline"`): discards unapplied draft selections and closes the drawer.
    - **Apply Filters** (`variant="default"`): commits draft selections to query state, resets pagination to page 1, and closes the drawer.

### 4.3 Right-Side Custom Columns Drawer (`Drawer direction="right"`)
- Triggered by the **Custom Columns** button next to **Delete** in the top-right toolbar.
- Lists all table columns, each with a leading drag handle (`GripVertical`), a shadcn `Switch` toggle, and the localized column name.
- **Actions** is locked at the top with its drag handle muted and toggle disabled (cannot be moved or hidden).
- Users can drag-and-drop data columns to reorder them and toggle visibility on/off.
- At least one data column must remain toggled ON; otherwise **Apply** is disabled with an inline warning.
- Sticky drawer footer: **Reset** on the left (restores default order and all columns visible), **Cancel** and **Apply** on the right. Applied column preferences persist in `localStorage` (`inhouse_monitoring_employees_columns_v1`).

---

## 5. Server Layer, Tenant Isolation & i18n

1. **Server Functions (`src/features/employees/server.ts`) & Object Storage (`src/integrations/storage/`):**
   - `listEmployeesFn` (`POST` with Zod validator): accepts `{ page, pageSize (10|20|50|100), sortBy (default "employeeCode"), sortDir (default "asc"), search, organizationIds[] (SUPER_ADMIN only), employeeRoleIds[], departments[], employmentStatuses[], employmentTypes[], workModes[], systemRoles[] }`. Enforces `requireAuth()` and **unconditionally scopes queries to `session.user.organizationId` for non-`SUPER_ADMIN` callers**, returning `{ items, totalCount, page, pageSize, totalPages }`.
   - `getEmployeeFilterOptionsFn` (`GET`): enforces `requireAuth()` + organization scoping and returns distinct sorted values for `organizations` (`SUPER_ADMIN` only), `employeeRoles`, and `departments`.
   - `getEmployeeDetailsFn` (`POST`): enforces `requireAuth()` + organization scoping, loads employee + role + manager + attachments, and signs avatar/document URLs via `StorageProvider`.
   - `updateEmployeeFn` (`POST`): enforces `requireAuth()` + organization scoping, validates same-org role/manager references and attachment limits, updates transactionally, cleans up removed storage objects, and appends `employee.updated` to `audit_log`.
   - `deleteEmployeeFn` & `deleteEmployeesBulkFn` (`POST`): enforce `requireAuth()` + organization scoping, delete/trash employee rows + storage objects, and append `employee.trashed` / `employee.permanently_deleted` to `audit_log`.
   - **Object Storage:** Prioritizes **Neon Object Storage** (`uploads` bucket via `files-sdk/neon` + `neon.ts` IaC) when `AWS_ENDPOINT_URL_S3`/`AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` are configured, with Cloudflare R2 and `.local-storage/` fallbacks.
2. **Internationalization (`ADR-004`):**
   - All column headers, search placeholder, filter/column/document drawer headings and buttons, kebab actions, View/Edit breadcrumbs, pagination text, and empty/loading states live in `src/i18n/locales/{en,ta,si}/employees.json` with 100% key parity across English, Tamil, and Sinhala.

---

## 6. UI Components (shadcn/ui)

- **Installed in `src/components/ui/`:** `table`, `avatar`, `popover`, `dropdown-menu`, `drawer`, `dialog`, `breadcrumb`, `sheet`, `accordion`, `checkbox`, `switch`, `input`, `select`, `button`, `badge`, `tooltip`, `alert-dialog`, `separator`, `skeleton`, `scroll-area`, `pagination`, `empty`.
