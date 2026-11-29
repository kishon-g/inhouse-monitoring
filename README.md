# Inhouse Monitoring

Multi-organization workforce, project, and timesheet monitoring platform built with **TanStack Start**, **React 19**, **Drizzle ORM**, **Neon PostgreSQL**, and **Better Auth**.

---

## Key Features

- **Authentication & Security:** Email/password authentication via Better Auth, mandatory/configurable two-factor authentication (TOTP authenticator, email OTP, and backup codes), password recovery & reset, and forced password change on first login.
- **Role-Based Access Control (RBAC):** Three-tier role hierarchy (`SUPER_ADMIN`, `ADMIN`, `USER`) with granular database-backed permissions (`role_permission`), route guards, and an Access Control management screen.
- **Multi-Organization Management:** Organization management with a Super Admin dashboard organization switcher for cross-org visibility and filtering.
- **Employee Directory & PII Encryption:** Full employee lifecycle management, custom employee roles, file attachments (Cloudflare R2 with local `.local-storage/` fallback), and envelope encryption for sensitive employee PII (`EMPLOYEE_ENCRYPTION_KEYS`).
- **Project Management & Assignments:** Create and manage organization projects and assign employees to project teams (`project`, `project_member`).
- **Timesheet Tracking:** Period-based timesheet and daily entry management (`timesheet`, `timesheet_entry`) with overlapping period support and date-picker selection.
- **Role-Based Dashboard & Analytics:** Interactive charts and KPIs powered by Recharts tailored to the signed-in user's role and active organization.
- **PDF & Excel Export Engine:** Generate formatted PDF (`@react-pdf/renderer`) and Excel (`exceljs`) exports for employees, timesheets, and audit/settings reports.
- **Unified Soft Delete & 30-Day Trash:** Recoverable soft deletion across core entities with a Trash workspace, restore actions, and automated 30-day purge (`/api/cron/purge-trash` via Vercel Cron).
- **Audit Logging:** Action and page-view audit trail (`audit_log`, `session_activity`) with filtering and pruning script (`scripts/prune-audit-logs.ts`).
- **Internationalization (i18n):** Multi-language support for **English (`en`)**, **Tamil (`ta`)**, and **Sinhala (`si`)**.
- **Error Monitoring & Support:** Client and server error reporting via Rollbar, plus an in-app support request dialog delivered via transactional email (Nodemailer + React Email).

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | [TanStack Start](https://tanstack.com/start), TanStack Router, TanStack Query, TanStack Table |
| **UI & Styling** | React 19, Tailwind CSS v4, Radix UI / shadcn, Lucide Icons, Recharts |
| **Database & ORM** | Neon PostgreSQL (`@neondatabase/serverless`), Drizzle ORM, Drizzle Kit |
| **Authentication** | Better Auth (`better-auth`, `@better-auth/infra`) |
| **Storage & Email** | Cloudflare R2 (`@aws-sdk/client-s3`) / local fallback, Nodemailer, React Email |
| **Exports** | `@react-pdf/renderer`, `@ag-media/react-pdf-table`, `exceljs` |
| **Observability** | Rollbar (`@rollbar/react`, `rollbar`) |
| **Tooling & Testing** | Vite 8, TypeScript, Biome, Vitest, Nitro (Vercel) |

---

## Getting Started

### Prerequisites

- **Node.js** (v22+ recommended)
- **pnpm**
- A **Neon PostgreSQL** database (or compatible PostgreSQL instance)

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in the required values:

```bash
cp .env.example .env.local
```

Key environment variables (see [`.env.example`](.env.example) for the full list):

- **Database:** `DATABASE_URL`, `DATABASE_URL_POOLER`
- **Authentication:** `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (e.g. `http://localhost:3000`), optional `BETTER_AUTH_API_KEY`
- **Email (SMTP):** `EMAIL_PROVIDER`, `EMAIL_FROM`, `EMAIL_FROM_NAME`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `ADMINISTRATOR_EMAIL`
- **Object Storage (optional locally):** `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` (falls back to `.local-storage/` when unset)
- **Error Monitoring (optional):** `VITE_PUBLIC_ROLLBAR_TOKEN`, `VITE_ROLLBAR_ENVIRONMENT`, `ROLLBAR_SERVER_TOKEN`, `ROLLBAR_ENVIRONMENT`
- **Employee PII Encryption:** `EMPLOYEE_ENCRYPTION_KEYS` (`<kid>:<base64-32-byte-key>`), `EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID` (e.g. `k1`)

### 3. Push or Migrate Database Schema

```bash
pnpm db:migrate
# or during local development:
pnpm db:push
```

### 4. Run the Development Server

```bash
pnpm dev
```

The application will be available at `http://localhost:3000`.

---

## Available Scripts

| Script | Description |
|---|---|
| `pnpm dev` | Start Vite development server on port `3000` |
| `pnpm build` | Build the production bundle with Vite / Nitro |
| `pnpm preview` | Preview the production build locally |
| `pnpm check` | Run Biome lint and format checks |
| `pnpm lint` | Run Biome linter |
| `pnpm format` | Run Biome formatter |
| `pnpm test` | Run unit and integration tests with Vitest |
| `pnpm exec tsc --noEmit` | Run TypeScript typechecking |
| `pnpm db:generate` | Generate Drizzle SQL migrations |
| `pnpm db:migrate` | Apply Drizzle migrations |
| `pnpm db:push` | Push Drizzle schema directly to the database |
| `pnpm db:pull` | Introspect database schema |
| `pnpm db:studio` | Open Drizzle Studio |

---

## Project Structure

```text
├── docs/                  # Architecture Decision Records (ADR-001 through ADR-019)
├── drizzle/               # Generated Drizzle SQL migrations
├── openspec/              # OpenSpec change proposals, specs, and design docs
├── scripts/               # Maintenance scripts (audit log pruning, trash purge)
├── src/
│   ├── components/        # Layout, shared, and UI (Radix/shadcn) components
│   ├── db/                # Drizzle schema and database connection
│   ├── features/          # Feature modules (auth, dashboard, employees, organizations,
│   │                      #   permissions, projects, settings, support, timesheets, trash)
│   ├── hooks/             # Custom React hooks
│   ├── i18n/              # Internationalization config and en/ta/si locale bundles
│   ├── integrations/      # Better Auth, email, Rollbar, storage, and TanStack Query setup
│   ├── lib/               # Shared utilities, env validation, PDF/Excel export engine
│   ├── routes/            # TanStack Router file-based routes (_app, _auth, _settings, api)
│   └── server/            # Server services, repositories, RBAC, crypto, audit, and email
├── .env.example           # Environment variable template
├── biome.json             # Biome linter & formatter configuration
├── drizzle.config.ts      # Drizzle Kit configuration
├── vercel.json            # Vercel framework & cron configuration
└── vitest.config.ts       # Vitest test configuration
```

---

## Development & Release Workflow

This repository follows the branching, pre-commit, and release workflow defined in [`docs/ADR-018-branching-commit-and-release-workflow.md`](docs/ADR-018-branching-commit-and-release-workflow.md):

- `main` and `develop` are protected; direct commits and pushes are blocked by `.githooks/` and GitHub branch protection.
- Create feature/chore/fix branches from `develop`, run `pnpm check` and `pnpm exec tsc --noEmit` before committing, and open a Pull Request into `develop` (Squash & Merge).
- Production releases are promoted from `develop` to `main` via `release/vX.X.X` branches.
