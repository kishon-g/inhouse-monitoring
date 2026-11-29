# Inhouse Monitoring — ADR-007: Multi-Organization, Employee Management, Role Hierarchy & Timesheets Data Model

> Canonical architectural specification for multi-organization tenancy, organization-scoped employee management, hierarchical employee roles, Admin-as-Employee support, employee registration/profile forms, timesheet submission & approval workflows, file storage, validation rules, and PostgreSQL schema.
>
> **Builds on:** `ADR-001` (Drizzle + Neon + Cloudflare R2 + Zod + React Hook Form), `ADR-002` (Better Auth & Login-Only Authentication), `ADR-003` (UI Restraint & Mobile Responsiveness), `ADR-004` (Trilingual i18n `en`/`ta`/`si`), `ADR-005` (Dashboard Shell & Sidebar), `ADR-006` (RBAC & User Management Hierarchy), `ADR-016` (Immutable Audit Logging).

---

## 1. Purpose & Domain Hierarchy

**Inhouse Monitoring** is a multi-organization employee management and timesheet tracking platform for companies and organizations.

### 1.1 Organizational & Access Hierarchy

```text
Platform (Inhouse Monitoring)
 └── SUPER_ADMIN (Platform-wide — sees & manages ALL organizations)
      └── Organization A (e.g., Acme Corp)
           ├── Organization ADMIN(s) (Scoped strictly to Organization A; may ALSO be an Employee)
           ├── Employee Role Hierarchy (per-organization tree/levels: e.g., Director → Manager → Lead → Employee → Intern)
           └── Employees (Strictly isolated to Organization A)
                └── Timesheets & Daily Entries (Submitted by Employee, approved via Role/Manager hierarchy or Org ADMIN)
      └── Organization B (e.g., Globex Ltd)
           └── ... (Strictly isolated from Organization A)
```

### 1.2 Core Multi-Tenancy & Role Rules
1. **Multi-Organization Support:** The platform hosts multiple independent organizations (`organization` table).
2. **Strict Organization Isolation:** Every employee, employee role, department, attachment, and timesheet belongs to **exactly one organization** (`organization_id NOT NULL`). Users in Organization A can **never** query, view, modify, or reference records in Organization B.
3. **Platform `SUPER_ADMIN`:**
   - Has visibility across **all organizations**.
   - Can create, edit, suspend, and archive organizations.
   - Can create and manage `ADMIN` accounts (and employees) within any organization.
   - Is not required to belong to a single organization (`user.organization_id` is `NULL` for platform `SUPER_ADMIN`).
4. **Organization `ADMIN`:**
   - Strictly bound to a single `organization_id` (`NOT NULL`).
   - Can manage only their own organization's employees, employee roles, departments, and timesheet approvals.
   - Can create employee accounts (`USER`) and (when permitted) manage organization configuration.
   - **Admin-as-Employee:** An `ADMIN` **can also be an employee** of their organization—holding an `employee` profile (1:1 linked to their `user` record), an organizational `employee_role`, a reporting manager (optional), and full ability to submit their own timesheets.
5. **Employee (`USER`):**
   - Strictly bound to a single `organization_id` (`NOT NULL`) with a linked `employee` record.
   - Can view their own profile and submit/manage their own timesheets.
   - If assigned a supervisory `employee_role` (or designated as a `manager_employee_id` for direct reports), can view and review timesheets of subordinates within the same organization.

### 1.3 System Auth Role vs. Organizational Employee Role
To keep security boundaries clean, **Inhouse Monitoring** separates two role concepts:
- **System Role (`user.role` — `SUPER_ADMIN` | `ADMIN` | `USER`):** Controls platform/organization administrative privileges and RBAC permissions (`ADR-006`, `ADR-011`).
- **Employee Role (`employee_role` table — per-organization hierarchy):** Models the company's internal job/organizational hierarchy (e.g., `CEO` → `VP / Director` → `Department Manager` → `Team Lead` → `Senior Staff` → `Staff` → `Intern`). Each role has a `parent_role_id` (tree structure) and numeric `hierarchy_level` (`1` = highest rank, ascending downward) so organizations can define custom reporting and timesheet approval chains.

---

## 2. Form Sections & Field Specifications

### 2.1 Organization Creation / Settings Form (`SUPER_ADMIN` / Org `ADMIN`)
| Field | Key | Type / Format | Min / Max Length & Validation Rules | Optionality |
|---|---|---|---|---|
| Organization Name | `name` | `text` | Min **2**, Max **150** chars; trimmed | **Required** |
| Organization Slug / Code | `slug` | `text` | Min **2**, Max **60** chars; lowercase alphanumeric + hyphens (`/^[a-z0-9-]+$/`); unique globally | **Required** |
| Organization Logo | `logoUrl` / `logoStorageKey` | `file` (image) | Max **2 MB**; `image/jpeg`, `image/png`, `image/webp` (**SVG blocked**) | Optional |
| Industry | `industry` | `text` | Max **100** chars | Optional |
| Contact Email | `contactEmail` | `email` | Valid email format | Optional |
| Contact Phone | `contactPhone` | `text` | Min **7**, Max **20** chars; international phone format | Optional |
| Website | `website` | `url` | Valid `https://` or `http://` URL | Optional |
| Address | `address` | `text` | Max **300** chars | Optional |
| Timezone | `timezone` | `text` (IANA) | Valid IANA timezone (e.g., `Asia/Colombo`, `UTC`) | **Required** (default `UTC`) |
| Status | `status` | `enum` | `ACTIVE`, `SUSPENDED`, `ARCHIVED` | **Required** (default `ACTIVE`) |

### 2.2 Employee Role Form (Per-Organization Hierarchy)
| Field | Key | Type / Format | Validation Rules | Optionality |
|---|---|---|---|---|
| Role Name | `name` | `text` | Min **2**, Max **100** chars; unique within `organization_id` | **Required** |
| Role Code | `code` | `text` | Min **2**, Max **40** chars; uppercase alphanumeric + `_`/`-`; unique within `organization_id` | Optional |
| Parent Role | `parentRoleId` | `fk` → `employee_role.id` | Must belong to same `organization_id`; cycle-free tree enforced server-side | Optional (root role if `null`) |
| Hierarchy Level | `hierarchyLevel` | `integer` | `>= 1` (`1` = top executive tier; child role level must be `> parent.hierarchyLevel`) | **Required** |
| Can Approve Timesheets | `canApproveTimesheets` | `boolean` | Determines whether holders of this role can approve subordinate timesheets | **Required** (default `false`) |
| Description | `description` | `text` | Max **300** chars | Optional |

### 2.3 Employee Registration & Profile Form
#### Section 1: Identity, Account & Avatar
| Field | Key | Type / Format | Min / Max Length & Validation Rules | Optionality |
|---|---|---|---|---|
| Avatar | `avatar` | `file` (image) | Max **2 MB**; `image/jpeg`, `image/png`, `image/webp` (**SVG strictly blocked**) | Optional |
| Employee Code | `employeeCode` | `text` | Min **2**, Max **32** chars (auto-generated e.g. `EMP-0001` or custom); unique per `organization_id` | **Required** |
| First Name | `firstName` | `text` | Min **2**, Max **60** chars; trimmed | **Required** |
| Last Name | `lastName` | `text` | Min **2**, Max **60** chars; trimmed | **Required** |
| Work Email | `workEmail` | `email` | Valid email; unique globally on `user.email` when login account is linked | **Required** |
| System Access Role | `systemRole` | `enum` | `USER` (default) or `ADMIN` (only `SUPER_ADMIN` or authorized `ADMIN` can grant `ADMIN`; grants Admin-as-Employee capability) | **Required** |
| Date of Birth | `dateOfBirth` | `date` (`YYYY-MM-DD`) | Valid past date, age >= 14 | Optional |
| Gender | `gender` | `enum` | `MALE`, `FEMALE`, `NON_BINARY`, `PREFER_NOT_TO_SAY` | Optional |
| National ID / Gov ID | `nationalId` | `text` | Min **5**, Max **30** chars; encrypted at rest when stored (`ADR-010`) | Optional |

#### Section 2: Contact & Emergency Information
| Field | Key | Type / Format | Validation Rules | Optionality |
|---|---|---|---|---|
| Primary Phone | `primaryPhone` | `text` | Min **7**, Max **20** chars; trimmed | **Required** |
| Secondary Phone | `secondaryPhone` | `text` | Min **7**, Max **20** chars when provided | Optional |
| Personal Email | `personalEmail` | `email` | Valid email when provided | Optional |
| Street Address 1 | `addressStreet1` | `text` | Max **150** chars | Optional |
| Street Address 2 | `addressStreet2` | `text` | Max **150** chars | Optional |
| City | `addressCity` | `text` | Max **100** chars | Optional |
| State / Province | `addressState` | `text` | Max **100** chars | Optional |
| Postal Code | `addressPostalCode` | `text` | Max **20** chars | Optional |
| Country | `addressCountry` | `text` | Max **100** chars | Optional |
| Emergency Contact Name | `emergencyContactName` | `text` | Min **2**, Max **100** chars when provided | Optional |
| Emergency Contact Relationship | `emergencyContactRelationship` | `text` | Max **50** chars | Optional |
| Emergency Contact Phone | `emergencyContactPhone` | `text` | Min **7**, Max **20** chars when provided | Optional |

#### Section 3: Employment & Organizational Placement
| Field | Key | Type / Format | Validation Rules | Optionality |
|---|---|---|---|---|
| Employee Role | `employeeRoleId` | `fk` → `employee_role.id` | Must belong to the same `organization_id` | **Required** |
| Department | `department` | `text` | Min **2**, Max **100** chars (or FK to `department` if expanded later) | Optional |
| Job Title | `jobTitle` | `text` | Min **2**, Max **100** chars | **Required** |
| Reporting Manager | `managerEmployeeId` | `fk` → `employee.id` | Must belong to the same `organization_id`; cannot be self; cycle-free reporting chain | Optional |
| Employment Type | `employmentType` | `enum` | `FULL_TIME`, `PART_TIME`, `CONTRACT`, `INTERN`, `FREELANCE` | **Required** |
| Work Mode | `workMode` | `enum` | `ONSITE`, `REMOTE`, `HYBRID` | **Required** (default `ONSITE`) |
| Employment Status | `employmentStatus` | `enum` | `ACTIVE`, `PROBATION`, `ON_LEAVE`, `SUSPENDED`, `TERMINATED` | **Required** (default `ACTIVE`) |
| Hire / Join Date | `hireDate` | `date` (`YYYY-MM-DD`) | Valid date | **Required** |
| Termination / End Date | `endDate` | `date` (`YYYY-MM-DD`) | Must be `>= hireDate` when provided | Optional |
| Work Location / Office | `workLocation` | `text` | Max **120** chars | Optional |
| Standard Weekly Hours | `weeklyHoursTarget` | `numeric` / `integer` | `1` to `80` hours (used as reference for timesheets, default `40`) | Optional (default `40`) |

#### Section 4: Employee Documents / Attachments (Optional)
| Field | Kind | Constraints | Allowed Formats | Optionality |
|---|---|---|---|---|
| Employee Documents | `CONTRACT`, `ID_DOCUMENT`, `CERTIFICATION`, `OTHER` | Max **10** files per employee; max **10 MB** per file | `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `image/jpeg`, `image/png`, `image/webp` (**SVG & executables strictly blocked**) | Optional |

### 2.4 Timesheet Submission Form (Employees & Admin-Employees)
| Field | Key | Type / Format | Validation Rules | Optionality |
|---|---|---|---|---|
| Timesheet Notes | `notes` | `text` | Max **500** chars | Optional |
| Entries (Repeatable Rows) | `entries[]` | Array of daily entries | At least **1** entry required before submitting (`SUBMITTED`) | **Required on submit** |
| ↳ Date | `workDate` | `date` (`YYYY-MM-DD`) | Any valid date; no enclosing period is entered by the user | **Required** |
| ↳ From Time | `fromTime` | `text` (`HH:mm`) | Valid 24h clock time (`00:00`–`23:59`) | **Required** |
| ↳ To Time | `toTime` | `text` (`HH:mm`) | Valid 24h clock time (`00:01`–`23:59`); must be strictly `> fromTime`; non-overlapping with other entries on the same `workDate` | **Required** |
| ↳ Project | `projectId` | `fk` → `project.id` | Must be an active project in the employee's organization to which the employee is assigned (`ADR-019`) | **Required** |
| ↳ Type of Work | `workType` | `enum` / `text` | Structured work type (e.g., `DEVELOPMENT`, `QA`, `DESIGN`, `MEETING`, `SUPPORT`, `DOCUMENTATION`, `GENERIC`, `OTHER`) | **Required** |
| ↳ Description | `description` | `text` | Min **2**, Max **1000** chars; trimmed | **Required** |

> **No user-entered period (amended):** The `Period Start` / `Period End` inputs were removed from the Timesheet form. A timesheet is defined solely by its entries. The server derives `timesheet.period_start` / `period_end` as `MIN` / `MAX` of the entries' `work_date` on every save (falling back to the current date when a draft has no entries) purely for ordering, display, and reporting. Multiple timesheets per employee MAY cover overlapping or identical date ranges.

> **Derived Duration:** `duration_minutes` is computed server-side from `toTime - fromTime` (and summed into `timesheet.total_minutes`), ensuring total logged duration per employee per day never exceeds `1440` minutes.

---

## 3. Database Schema Architecture (`src/db/schema.ts`)

Use a **normalized relational multi-tenant schema** in Neon PostgreSQL (Drizzle ORM). Every tenant-owned table carries `organization_id` with composite indexes for fast tenant-scoped queries.

### 3.1 `organization` Table
- `id` (`text`, primary key)
- `name` (`text`, not null)
- `slug` (`text`, not null, unique, indexed)
- `logo_storage_key` (`text`, nullable)
- `industry` (`text`, nullable)
- `contact_email` (`text`, nullable)
- `contact_phone` (`text`, nullable)
- `website` (`text`, nullable)
- `address` (`text`, nullable)
- `timezone` (`text`, not null, default `"UTC"`)
- `status` (`organization_status` pgEnum: `ACTIVE`, `SUSPENDED`, `ARCHIVED`, default `"ACTIVE"`)
- `created_by` (`text`, FK → `user.id`, `onDelete: "set null"`)
- `created_at` (`timestamp`), `updated_at` (`timestamp`)

### 3.2 `user` Table Extension (`ADR-002`, `ADR-006`)
Add nullable organization binding to the existing Better Auth `user` table:
- `organization_id` (`text`, nullable, FK → `organization.id`, `onDelete: "restrict"`, indexed)
  - `NULL` for platform `SUPER_ADMIN` accounts.
  - **Required (`NOT NULL` enforced in application/check constraint)** for `ADMIN` and `USER` accounts.

### 3.3 `employee_role` Table (Per-Organization Role Hierarchy)
- `id` (`text`, primary key)
- `organization_id` (`text`, not null, FK → `organization.id`, `onDelete: "cascade"`, indexed)
- `name` (`text`, not null) — unique per `(organization_id, name)`
- `code` (`text`, nullable) — unique per `(organization_id, code)` when non-null
- `parent_role_id` (`text`, nullable, self-FK → `employee_role.id`, `onDelete: "set null"`)
- `hierarchy_level` (`integer`, not null, default `1`)
- `can_approve_timesheets` (`boolean`, not null, default `false`)
- `description` (`text`, nullable)
- `created_at` (`timestamp`), `updated_at` (`timestamp`)

### 3.4 `employee` Table
- `id` (`text`, primary key)
- `organization_id` (`text`, not null, FK → `organization.id`, `onDelete: "cascade"`, indexed)
- `user_id` (`text`, nullable, unique, FK → `user.id`, `onDelete: "set null"`, indexed) — links 1:1 to a login account (`USER` or `ADMIN`, enabling **Admin-as-Employee**)
- `employee_code` (`text`, not null) — unique per `(organization_id, employee_code)`
- **Identity:** `first_name` (`text`), `last_name` (`text`), `avatar_storage_key` (`text`, nullable), `date_of_birth` (`date`, nullable), `gender` (`employee_gender` pgEnum, nullable), `national_id` (`text`, nullable — encrypted per `ADR-010`)
- **Contact:** `work_email` (`text`, not null), `personal_email` (`text`, nullable), `primary_phone` (`text`, not null), `secondary_phone` (`text`, nullable)
- **Address:** `address_street_1` (`text`, nullable), `address_street_2` (`text`, nullable), `address_city` (`text`, nullable), `address_state` (`text`, nullable), `address_postal_code` (`text`, nullable), `address_country` (`text`, nullable)
- **Emergency Contact:** `emergency_contact_name` (`text`, nullable), `emergency_contact_relationship` (`text`, nullable), `emergency_contact_phone` (`text`, nullable)
- **Employment:** `employee_role_id` (`text`, not null, FK → `employee_role.id`, `onDelete: "restrict"`, indexed), `manager_employee_id` (`text`, nullable, self-FK → `employee.id`, `onDelete: "set null"`, indexed), `department` (`text`, nullable), `job_title` (`text`, not null), `employment_type` (`employment_type` pgEnum), `work_mode` (`work_mode` pgEnum), `employment_status` (`employment_status` pgEnum), `hire_date` (`date`, not null), `end_date` (`date`, nullable), `work_location` (`text`, nullable), `weekly_hours_target` (`integer`, default `40`)
- **Soft Delete & Audit:** `deleted_at` (`timestamp`, nullable, indexed), `deleted_by` (`text`, nullable, FK → `user.id`, `onDelete: "set null"`), `created_by` (`text`, FK → `user.id`, `onDelete: "set null"`), `updated_by` (`text`, FK → `user.id`, `onDelete: "set null"`), `created_at` (`timestamp`), `updated_at` (`timestamp`)

### 3.5 `employee_attachment` Table
- `id` (`text`, primary key)
- `organization_id` (`text`, not null, FK → `organization.id`, `onDelete: "cascade"`, indexed)
- `employee_id` (`text`, not null, FK → `employee.id`, `onDelete: "cascade"`, indexed)
- `kind` (`employee_attachment_kind` pgEnum: `CONTRACT`, `ID_DOCUMENT`, `CERTIFICATION`, `OTHER`)
- `storage_key` (`text`, not null, unique)
- `file_name` (`text`, not null)
- `mime_type` (`text`, not null)
- `size_bytes` (`integer`, not null)
- `uploaded_by` (`text`, FK → `user.id`, `onDelete: "set null"`)
- `created_at` (`timestamp`)

### 3.6 `timesheet` Table
- `id` (`text`, primary key)
- `organization_id` (`text`, not null, FK → `organization.id`, `onDelete: "cascade"`, indexed)
- `employee_id` (`text`, not null, FK → `employee.id`, `onDelete: "cascade"`, indexed)
- `period_start` (`date`, not null) — **server-derived** `MIN(timesheet_entry.work_date)`; not user input
- `period_end` (`date`, not null) — **server-derived** `MAX(timesheet_entry.work_date)`; not user input
- `status` (`timesheet_status` pgEnum: `DRAFT`, `SUBMITTED`, `APPROVED`, `REJECTED`, default `"DRAFT"`)
- `total_minutes` (`integer`, not null, default `0`)
- `notes` (`text`, nullable)
- `submitted_at` (`timestamp`, nullable)
- `reviewed_by_user_id` (`text`, nullable, FK → `user.id`, `onDelete: "set null"`)
- `reviewed_at` (`timestamp`, nullable)
- `rejection_reason` (`text`, nullable)
- `created_at` (`timestamp`), `updated_at` (`timestamp`)
- **Index:** `(organization_id, employee_id, period_start, period_end)` (non-unique; the former unique constraint was dropped when user-entered periods were removed)
- **Composite Index:** `(organization_id, status, period_start)`

### 3.7 `timesheet_entry` Table
- `id` (`text`, primary key)
- `organization_id` (`text`, not null, FK → `organization.id`, `onDelete: "cascade"`, indexed)
- `timesheet_id` (`text`, not null, FK → `timesheet.id`, `onDelete: "cascade"`, indexed)
- `work_date` (`date`, not null, indexed)
- `from_time` (`text`, not null — `HH:mm`)
- `to_time` (`text`, not null — `HH:mm`, strictly `> from_time`)
- `duration_minutes` (`integer`, not null — derived from `to_time - from_time`)
- `project_id` (`text`, not null, FK → `project.id`, `onDelete: "restrict"`, indexed — see `ADR-019`)
- `work_type` (`timesheet_work_type` pgEnum: `DEVELOPMENT`, `QA`, `DESIGN`, `MEETING`, `SUPPORT`, `DOCUMENTATION`, `GENERIC`, `OTHER`, not null)
- `description` (`text`, not null)
- `created_at` (`timestamp`), `updated_at` (`timestamp`)

---

## 4. File Storage & Upload Security (Cloudflare R2 — `ADR-001`)

1. **Tenant-Prefixed Private Bucket Keys:** All files are stored via `StorageProvider` (`src/integrations/storage/`) inside a private Cloudflare R2 bucket with strict organization prefixes:
   - `orgs/{organizationId}/logo/{uuid}.{ext}`
   - `orgs/{organizationId}/employees/{employeeId}/avatar/{uuid}.{ext}`
   - `orgs/{organizationId}/employees/{employeeId}/documents/{uuid}.{ext}`
2. **Server-Side Validation:** Enforce magic-byte & MIME allowlists (`JPG`/`PNG`/`WebP` for avatars/logos; `PDF`/`DOCX`/`JPG`/`PNG`/`WebP` for documents), size caps (`2 MB` avatars/logos, `10 MB` documents), and **strictly block SVG and executables**.
3. **Presigned Tenant-Checked Access:** Every download/preview endpoint verifies both authentication (`requireAuth()`) and organization membership before minting a short-lived presigned URL.

---

## 5. Authorization, Tenant Isolation & Audit Rules

1. **Mandatory Organization Scoping (`requireOrgScope`):**
   - Every server function and repository query for employees, roles, attachments, and timesheets MUST derive `organizationId` from the authenticated session (`session.user.organizationId`) for `ADMIN` and `USER` roles—**never trust a client-supplied `organizationId` for non-`SUPER_ADMIN` callers**.
   - `SUPER_ADMIN` may explicitly pass a target `organizationId` (or list across all organizations).
   - Cross-tenant foreign keys (e.g., assigning an `employee_role` or `manager_employee_id` from another organization) MUST be rejected server-side with `403 Forbidden` / `400 Bad Request`.
2. **Timesheet State Machine & Approval Rules:**
   - `DRAFT` → `SUBMITTED` (by the owning employee; requires `>= 1` entry).
   - `SUBMITTED` → `APPROVED` or `REJECTED` (by the employee's reporting manager, a higher-ranked role holder with `can_approve_timesheets = true`, an organization `ADMIN`, or `SUPER_ADMIN`; **self-approval is blocked** unless explicitly performed by a `SUPER_ADMIN` override).
   - `REJECTED` → `DRAFT` / `SUBMITTED` (editable and resubmittable by the employee; `rejection_reason` required on rejection).
   - `APPROVED` timesheets are immutable to the employee.
3. **Immutable Audit Logging (`ADR-016`):**
   - Record `organization.created`, `organization.updated`, `employee_role.created/updated/deleted`, `employee.created/updated/trashed/restored/permanently_deleted`, and `timesheet.submitted/approved/rejected` in `audit_log` with `organizationId` in metadata (zero plaintext PII).

---

## 6. UI/UX & Internationalization (`ADR-003`, `ADR-004`, `ADR-005`)

- **Navigation:**
  - `SUPER_ADMIN` sees **Organizations** (`/organizations`) plus organization switcher/filtering across **Employees** (`/employees`) and **Timesheets** (`/timesheets`).
  - Organization `ADMIN` sees **Employees** (`/employees`), **Employee Roles** (`/settings/roles` or `/employees/roles`), **Timesheets** (`/timesheets` — own + team approvals), and **Settings**.
  - `USER` (Employee) sees **My Timesheets** (`/timesheets`), **Team Timesheets** (if `can_approve_timesheets` or has direct reports), and **My Profile**.
- **Employee Registration Form:** Uses the sectioned accordion layout (`ADR-003`, `ADR-005`) with left section status sidebar (collapsing to a mobile indicator strip on `< lg`) covering Identity & Avatar, Contact & Emergency, Employment & Role Placement, and Documents.
- **Internationalization (`ADR-004`):** All labels, enums, statuses, validation errors, and toasts live in `src/i18n/locales/{en,ta,si}/` (`organizations.json`, `employees.json`, `timesheets.json`) with 100% key parity across English, Tamil, and Sinhala.

---

## 7. AI Agent Rules

AI coding agents implementing or modifying organizations, employees, roles, or timesheets MUST:
1. Enforce **strict `organization_id` tenant isolation** in every repository query, server function, and storage key—never trusting client-provided `organizationId` for `ADMIN` or `USER` callers.
2. Support **Admin-as-Employee** by linking `employee.user_id` to `user.id` regardless of whether `user.role` is `USER` or `ADMIN`.
3. Validate acyclic `employee_role.parent_role_id` and `employee.manager_employee_id` hierarchies within the same organization.
4. Keep **System Role (`user.role`)** separate from **Organizational Employee Role (`employee_role`)**.
5. Validate all inputs with shared Zod schemas, store avatars/documents via `StorageProvider` (blocking SVG), maintain trilingual i18n parity (`en`, `ta`, `si`), and log all mutations to `audit_log`.
